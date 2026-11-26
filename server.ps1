# EduForge Full-Stack Web and REST API Server in PowerShell (B2B SaaS Update)

$port = 3000
Set-Location $PSScriptRoot
$dbFile = Join-Path $PSScriptRoot "database.json"

# Helper: Read Database
function Get-DB {
    if (Test-Path $dbFile) {
        $content = [System.IO.File]::ReadAllText($dbFile, [System.Text.Encoding]::UTF8)
        return ConvertFrom-Json $content
    }
    return $null
}

# Helper: Save Database
function Save-DB($db) {
    $content = ConvertTo-Json $db -Depth 100
    [System.IO.File]::WriteAllText($dbFile, $content, [System.Text.Encoding]::UTF8)
}

# Helper: Parse Cookie Header
function Get-Cookie($request, $name) {
    $cookieHeader = $request.Headers.Get("Cookie")
    if ($cookieHeader) {
        $parts = $cookieHeader.Split(';')
        foreach ($part in $parts) {
            $kv = $part.Trim().Split('=')
            if ($kv[0] -eq $name) {
                return [System.Uri]::UnescapeDataString($kv[1])
            }
        }
    }
    return $null
}

# Helper: Read Request Body JSON
function Get-BodyJSON($request) {
    if ($request.HasEntityBody) {
        $reader = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)
        $body = $reader.ReadToEnd()
        $reader.Close()
        if ($body) {
            return ConvertFrom-Json $body
        }
    }
    return $null
}

# Helper: Send JSON Response
function Send-JSON($response, $obj, $statusCode = 200) {
    $json = ConvertTo-Json $obj -Depth 100
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    $response.StatusCode = $statusCode
    $response.ContentType = "application/json; charset=utf-8"
    $response.ContentLength64 = $bytes.Length
    $response.OutputStream.Write($bytes, 0, $bytes.Length)
}

# Start HttpListener
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")
$listener.Prefixes.Add("http://127.0.0.1:$port/")

try {
    $listener.Start()
    Write-Host "============================================="
    Write-Host "EduForge B2B Server running on http://localhost:$port"
    Write-Host "Local Database: $dbFile"
    Write-Host "Press Ctrl+C to stop the server"
    Write-Host "============================================="
} catch {
    Write-Host "Error starting server: $_"
    exit 1
}

$currentDir = Get-Location

while ($listener.IsListening) {
    try {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response
        
        $response.Headers.Add("Access-Control-Allow-Origin", "*")
        $response.Headers.Add("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        $response.Headers.Add("Access-Control-Allow-Headers", "Content-Type")

        if ($request.HttpMethod -eq "OPTIONS") {
            $response.StatusCode = 200
            $response.Close()
            continue
        }

        $path = $request.Url.LocalPath
        
        # ==================================================================
        # REST API ROUTES
        # ==================================================================
        if ($path.StartsWith("/api/")) {
            $db = Get-DB
            if ($null -eq $db) {
                Send-JSON $response @{ error = "Database not initialized" } 500
                $response.Close()
                continue
            }

            # ROUTE: POST /api/auth/login
            if ($path -eq "/api/auth/login" -and $request.HttpMethod -eq "POST") {
                $body = Get-BodyJSON $request
                $user = $db.users | Where-Object { $_.email -eq $body.email }
                
                if ($user) {
                    $response.Headers.Add("Set-Cookie", "user_email=$($user.email); Path=/; Max-Age=3600; SameSite=Lax")
                    
                    # Attach B2B tenant config if b2bId matches
                    $b2bInfo = $null
                    if ($user.b2bId -and $db.b2b.$($user.b2bId)) {
                        $b2bInfo = $db.b2b.$($user.b2bId)
                    }
                    $userWithB2B = Add-Member -InputObject $user -MemberType NoteProperty -Name "b2b" -Value $b2bInfo -PassThru -Force
                    Send-JSON $response @{ success = $true; user = $userWithB2B }
                } else {
                    Send-JSON $response @{ error = "Email no registrado" } 401
                }
            }

            # ROUTE: GET /api/catalog
            elseif ($path -eq "/api/catalog" -and $request.HttpMethod -eq "GET") {
                $email = Get-Cookie $request "user_email"
                $catalog = $db.catalog
                
                # Check if prices should be hidden for B2B company
                if ($email) {
                    $user = $db.users | Where-Object { $_.email -eq $email }
                    if ($user.b2bId -and $db.b2b.$($user.b2bId)) {
                        $b2b = $db.b2b.$($user.b2bId)
                        if ($b2b.habilitarPrecios -eq $false) {
                            # Map prices as "Incluido por Empresa"
                            $newCatalog = @()
                            foreach ($item in $catalog) {
                                if ($item.estado -ne "adquirido") {
                                    $item.precio = "Empresa (SaaS)"
                                }
                                $newCatalog += $item
                            }
                            $catalog = $newCatalog
                        }
                    }
                }
                Send-JSON $response $catalog
            }
            
            # ROUTE: GET /api/course
            elseif ($path -eq "/api/course" -and $request.HttpMethod -eq "GET") {
                $email = Get-Cookie $request "user_email"
                $course = $db.course
                
                if ($email -and $db.students.$email) {
                    $student = $db.students.$email
                    $course = Add-Member -InputObject $course -MemberType NoteProperty -Name "progress" -Value $student -PassThru -Force
                }
                Send-JSON $response $course
            }

            # ROUTE: POST /api/course/lessons/toggle
            elseif ($path -eq "/api/course/lessons/toggle" -and $request.HttpMethod -eq "POST") {
                $email = Get-Cookie $request "user_email"
                if (-not $email) {
                    Send-JSON $response @{ error = "No autenticado" } 401
                    $response.Close()
                    continue
                }

                $body = Get-BodyJSON $request
                $lecId = $body.lessonId

                if (-not $db.students.$email) {
                    $db.students | Add-Member -MemberType NoteProperty -Name $email -Value @{
                        lecCompleted = @{}
                        examAttempts = 0
                        bestScore = $null
                        passed = $false
                        certificateCode = $null
                    }
                }

                $student = $db.students.$email
                if (-not $student.lecCompleted) {
                    $student.lecCompleted = @{}
                }

                $currentVal = $student.lecCompleted.$lecId
                if ($currentVal) {
                    $student.lecCompleted.$lecId = $false
                } else {
                    $student.lecCompleted.$lecId = $true
                }

                Save-DB $db
                Send-JSON $response @{ success = $true; completed = $student.lecCompleted.$lecId }
            }

            # ROUTE: GET /api/comments
            elseif ($path -eq "/api/comments" -and $request.HttpMethod -eq "GET") {
                $lecId = $request.QueryString["leccionId"]
                $filtered = $db.comments | Where-Object { $_.leccionId -eq $lecId }
                if ($null -eq $filtered) { $filtered = @() }
                Send-JSON $response $filtered
            }

            # ROUTE: POST /api/comments
            elseif ($path -eq "/api/comments" -and $request.HttpMethod -eq "POST") {
                $email = Get-Cookie $request "user_email"
                if (-not $email) {
                    Send-JSON $response @{ error = "No autenticado" } 401
                    $response.Close()
                    continue
                }

                $user = $db.users | Where-Object { $_.email -eq $email }
                $body = Get-BodyJSON $request
                
                $userObj = @{
                    nombre = $user.nombre
                    apellido = $user.apellido
                    rol = switch ($user.rol) {
                        "administrador" { "PROFESOR" }
                        "colaborador"   { "COLABORADOR" }
                        default         { "ESTUDIANTE" }
                    }
                    avatar = $user.avatar
                }

                if ($body.parentId) {
                    $parent = $db.comments | Where-Object { $_.id -eq $body.parentId }
                    if ($parent) {
                        if (-not $parent.respuestas) { $parent.respuestas = @() }
                        $repliesList = [System.Collections.ArrayList]::new()
                        foreach ($r in $parent.respuestas) { [void]$repliesList.Add($r) }
                        [void]$repliesList.Add(@{
                            id = "reply-$(Get-Random)"
                            usuario = $userObj
                            contenido = $body.contenido
                            creado_en = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
                        })
                        $parent.respuestas = $repliesList.ToArray()
                    }
                } else {
                    $commentsList = [System.Collections.ArrayList]::new()
                    foreach ($c in $db.comments) { [void]$commentsList.Add($c) }
                    [void]$commentsList.Add(@{
                        id = "com-$(Get-Random)"
                        leccionId = $body.leccionId
                        usuario = $userObj
                        contenido = $body.contenido
                        creado_en = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
                        respuestas = @()
                    })
                    $db.comments = $commentsList.ToArray()
                }

                Save-DB $db
                Send-JSON $response @{ success = $true }
            }

            # ROUTE: POST /api/exam/submit
            elseif ($path -eq "/api/exam/submit" -and $request.HttpMethod -eq "POST") {
                $email = Get-Cookie $request "user_email"
                if (-not $email) {
                    Send-JSON $response @{ error = "No autenticado" } 401
                    $response.Close()
                    continue
                }

                $student = $db.students.$email
                $course = $db.course
                $body = Get-BodyJSON $request

                # Check if exams are disabled for this B2B user
                $user = $db.users | Where-Object { $_.email -eq $email }
                if ($user.b2bId -and $db.b2b.$($user.b2bId)) {
                    $b2b = $db.b2b.$($user.b2bId)
                    if ($b2b.habilitarExamenes -eq $false) {
                        Send-JSON $response @{ error = "Las evaluaciones han sido inhabilitadas para tu organización." } 403
                        $response.Close()
                        continue
                    }
                }

                if ($student.examAttempts -ge $course.examen.intentosMaximos) {
                    Send-JSON $response @{ error = "Has superado el máximo de intentos" } 400
                    $response.Close()
                    continue
                }

                $correctCount = 0
                $totalQuestions = $course.examen.preguntas.Count
                
                foreach ($q in $course.examen.preguntas) {
                    $qId = $q.id
                    $userAns = $body.answers.$qId
                    if ($userAns -eq $q.correctaId) {
                        $correctCount++
                    }
                }

                $score = [Math]::Round(($correctCount / $totalQuestions) * 20)
                $passed = $score -ge $course.examen.puntajeAprobacion

                $student.examAttempts++
                if ($null -eq $student.bestScore -or $score -gt $student.bestScore) {
                    $student.bestScore = $score
                }

                if ($passed) {
                    $student.passed = $true
                    if (-not $student.certificateCode) {
                        $student.certificateCode = "CER-2026-" + (1000..9999 | Get-Random) + "-" + (10..99 | Get-Random)
                        if (-not $db.certificates) { $db.certificates = @{} }
                        
                        $certObj = @{
                            estudiante = "$($db.users | Where-Object { $_.email -eq $email } | Select-Object -ExpandProperty nombre) $($db.users | Where-Object { $_.email -eq $email } | Select-Object -ExpandProperty apellido)"
                            curso = $course.titulo
                            nota = $score
                            fecha = (Get-Date).ToString("dd 'de' MMMM 'de' yyyy", [System.Globalization.CultureInfo]::GetCultureInfo("es-PE"))
                            gerente = "Leonardo R. Arias Limaylla"
                            directora = "Maleny M. Uscamayta Crisostomo"
                        }
                        $db.certificates | Add-Member -MemberType NoteProperty -Name $student.certificateCode -Value $certObj -Force
                    }
                }

                Save-DB $db
                Send-JSON $response @{
                    success = $true
                    score = $score
                    passed = $passed
                    correctCount = $correctCount
                    totalQuestions = $totalQuestions
                    attemptsLeft = ($course.examen.intentosMaximos - $student.examAttempts)
                    certificateCode = $student.certificateCode
                }
            }

            # ROUTE: GET /api/certificates/validate
            elseif ($path -eq "/api/certificates/validate" -and $request.HttpMethod -eq "GET") {
                $code = $request.QueryString["code"]
                if ($code) { $code = $code.Trim().ToUpper() }
                
                if ($db.certificates.$code) {
                    Send-JSON $response $db.certificates.$code
                } else {
                    Send-JSON $response @{ error = "Certificado no encontrado" } 404
                }
            }

            # ROUTE: GET /api/coupons/validate
            elseif ($path -eq "/api/coupons/validate" -and $request.HttpMethod -eq "GET") {
                $code = $request.QueryString["code"]
                if ($code) { $code = $code.Trim().ToUpper() }
                
                $coupon = $db.coupons | Where-Object { $_.code -eq $code }
                if ($coupon) {
                    Send-JSON $response $coupon
                } else {
                    Send-JSON $response @{ error = "Cupón no válido" } 404
                }
            }

            # ROUTE: GET /api/student/external-certificates
            elseif ($path -eq "/api/student/external-certificates" -and $request.HttpMethod -eq "GET") {
                $email = Get-Cookie $request "user_email"
                if (-not $email) {
                    Send-JSON $response @{ error = "No autorizado" } 401
                    $response.Close()
                    continue
                }

                $list = $db.externalCertificates.$email
                if ($null -eq $list) { $list = @() }
                Send-JSON $response $list
            }

            # ROUTE: POST /api/student/external-certificates
            elseif ($path -eq "/api/student/external-certificates" -and $request.HttpMethod -eq "POST") {
                $email = Get-Cookie $request "user_email"
                if (-not $email) {
                    Send-JSON $response @{ error = "No autorizado" } 401
                    $response.Close()
                    continue
                }

                $body = Get-BodyJSON $request
                
                if (-not $db.externalCertificates.$email) {
                    $db.externalCertificates | Add-Member -MemberType NoteProperty -Name $email -Value @() -Force
                }

                $newList = [System.Collections.ArrayList]::new()
                foreach ($c in $db.externalCertificates.$email) { [void]$newList.Add($c) }
                
                $hash = "SHA-256: " + (0..31 | ForEach-Object { (Get-Random -Minimum 0 -Maximum 255).ToString("x2") } | join-string -separator "")

                [void]$newList.Add(@{
                    id = "ext-cert-$(Get-Random)"
                    titulo = $body.titulo
                    institucion = $body.institucion
                    fecha = $body.fecha
                    archivo = $body.archivo
                    hash = $hash
                })

                $db.externalCertificates.$email = $newList.ToArray()
                Save-DB $db
                Send-JSON $response @{ success = $true }
            }

            # ROUTE: POST /api/admin/courses
            elseif ($path -eq "/api/admin/courses" -and $request.HttpMethod -eq "POST") {
                $email = Get-Cookie $request "user_email"
                $user = $db.users | Where-Object { $_.email -eq $email }
                if (-not $user -or $user.rol -ne "administrador") {
                    Send-JSON $response @{ error = "Acceso denegado" } 403
                    $response.Close()
                    continue
                }

                $body = Get-BodyJSON $request
                $action = $body.action

                if ($action -eq "add") {
                    $newId = "course-$(Get-Random)"
                    $newCatalogItem = @{
                        id = $newId
                        titulo = $body.titulo
                        categoria = $body.categoria
                        precio = $body.precio
                        estado = "disponible"
                    }
                    
                    $catList = [System.Collections.ArrayList]::new()
                    foreach ($c in $db.catalog) { [void]$catList.Add($c) }
                    [void]$catList.Add($newCatalogItem)
                    $db.catalog = $catList.ToArray()
                }
                elseif ($action -eq "edit") {
                    $targetId = $body.id
                    $item = $db.catalog | Where-Object { $_.id -eq $targetId }
                    if ($item) {
                        $item.titulo = $body.titulo
                        $item.categoria = $body.categoria
                        $item.precio = $body.precio
                    }

                    if ($db.course.id -eq $targetId) {
                        $db.course.titulo = $body.titulo
                        $db.course.categoria = $body.categoria
                        $db.course.profesor.nombre = $body.profesorNombre
                        $db.course.profesor.apellido = $body.profesorApellido
                        $db.course.whatsappGroup = $body.whatsappGroup
                        $db.course.brochure = $body.brochure
                        $db.course.descripcion = $body.descripcion
                    }
                }

                Save-DB $db
                Send-JSON $response @{ success = $true }
            }

            # ROUTE: /api/admin/coupons (GET & POST)
            elseif ($path -eq "/api/admin/coupons") {
                $email = Get-Cookie $request "user_email"
                $user = $db.users | Where-Object { $_.email -eq $email }
                if (-not $user -or $user.rol -ne "administrador") {
                    Send-JSON $response @{ error = "Acceso denegado" } 403
                    $response.Close()
                    continue
                }

                if ($request.HttpMethod -eq "GET") {
                    Send-JSON $response $db.coupons
                }
                elseif ($request.HttpMethod -eq "POST") {
                    $body = Get-BodyJSON $request
                    $action = $body.action

                    if ($action -eq "add") {
                        $newCoupon = @{
                            code = $body.code.ToUpper()
                            type = "percent"
                            value = [int]$body.value
                        }
                        $coupList = [System.Collections.ArrayList]::new()
                        foreach ($c in $db.coupons) { [void]$coupList.Add($c) }
                        [void]$coupList.Add($newCoupon)
                        $db.coupons = $coupList.ToArray()
                    }
                    elseif ($action -eq "delete") {
                        $targetCode = $body.code.ToUpper()
                        $db.coupons = @($db.coupons | Where-Object { $_.code -ne $targetCode })
                    }

                    Save-DB $db
                    Send-JSON $response @{ success = $true }
                }
            }

            # ROUTE: /api/admin/settings (GET & POST)
            elseif ($path -eq "/api/admin/settings") {
                if ($request.HttpMethod -eq "GET") {
                    Send-JSON $response $db.settings
                }
                elseif ($request.HttpMethod -eq "POST") {
                    $email = Get-Cookie $request "user_email"
                    $user = $db.users | Where-Object { $_.email -eq $email }
                    if (-not $user -or $user.rol -ne "administrador") {
                        Send-JSON $response @{ error = "Acceso denegado" } 403
                        $response.Close()
                        continue
                    }

                    $body = Get-BodyJSON $request
                    $db.settings.currency = $body.currency
                    $db.settings.enableTax = $body.enableTax
                    $db.settings.taxRate = [int]$body.taxRate
                    $db.settings.globalDiscount = [int]$body.globalDiscount
                    
                    Save-DB $db
                    Send-JSON $response @{ success = $true }
                }
            }

            # ROUTE: /api/admin/quotes (GET & POST)
            elseif ($path -eq "/api/admin/quotes") {
                $email = Get-Cookie $request "user_email"
                $user = $db.users | Where-Object { $_.email -eq $email }
                if (-not $user -or ($user.rol -ne "administrador" -and $user.rol -ne "estudiante")) {
                    Send-JSON $response @{ error = "Acceso denegado" } 403
                    $response.Close()
                    continue
                }

                if ($request.HttpMethod -eq "GET") {
                    if ($user.rol -eq "administrador") {
                        Send-JSON $response $db.quotes
                    } else {
                        if ($user.b2bId -and $db.b2b.$($user.b2bId)) {
                            $compName = $db.b2b.$($user.b2bId).nombre
                            $filtered = $db.quotes | Where-Object { $_.empresa -eq $compName }
                            if ($null -eq $filtered) { $filtered = @() }
                            Send-JSON $response $filtered
                        } else {
                            Send-JSON $response @()
                        }
                    }
                }
                elseif ($request.HttpMethod -eq "POST") {
                    $body = Get-BodyJSON $request
                    $action = $body.action

                    if ($action -eq "add") {
                        $newQuote = @{
                            id = "quote-$(Get-Random)"
                            empresa = $body.empresa
                            curso = $body.curso
                            licencias = [int]$body.licencias
                            precioUnitario = [double]$body.precioUnitario
                            total = [double]$body.total
                            estado = "pendiente"
                            fecha = (Get-Date).ToString("dd 'de' MMMM 'de' yyyy", [System.Globalization.CultureInfo]::GetCultureInfo("es-PE"))
                            contacto = $user.email
                        }
                        
                        $qList = [System.Collections.ArrayList]::new()
                        if ($db.quotes) { foreach ($q in $db.quotes) { [void]$qList.Add($q) } }
                        [void]$qList.Add($newQuote)
                        $db.quotes = $qList.ToArray()
                    }
                    elseif ($action -eq "approve") {
                        if ($user.rol -ne "administrador") {
                            Send-JSON $response @{ error = "Acceso denegado" } 403
                            $response.Close()
                            continue
                        }
                        $qId = $body.id
                        $match = $db.quotes | Where-Object { $_.id -eq $qId }
                        if ($match) {
                            $match.estado = "aprobada"
                        }
                    }
                    elseif ($action -eq "delete") {
                        if ($user.rol -ne "administrador") {
                            Send-JSON $response @{ error = "Acceso denegado" } 403
                            $response.Close()
                            continue
                        }
                        $qId = $body.id
                        $db.quotes = @($db.quotes | Where-Object { $_.id -ne $qId })
                    }

                    Save-DB $db
                    Send-JSON $response @{ success = $true }
                }
            }

            # ROUTE: GET /api/admin/b2b
            elseif ($path -eq "/api/admin/b2b" -and $request.HttpMethod -eq "GET") {
                $email = Get-Cookie $request "user_email"
                $user = $db.users | Where-Object { $_.email -eq $email }
                if (-not $user -or $user.rol -ne "administrador") {
                    Send-JSON $response @{ error = "Acceso denegado" } 403
                    $response.Close()
                    continue
                }
                
                Send-JSON $response $db.b2b
            }

            # ROUTE: POST /api/admin/b2b/config
            elseif ($path -eq "/api/admin/b2b/config" -and $request.HttpMethod -eq "POST") {
                $email = Get-Cookie $request "user_email"
                $user = $db.users | Where-Object { $_.email -eq $email }
                if (-not $user -or $user.rol -ne "administrador") {
                    Send-JSON $response @{ error = "Acceso denegado" } 403
                    $response.Close()
                    continue
                }

                $body = Get-BodyJSON $request
                $companyId = $body.companyId
                
                if ($db.b2b.$companyId) {
                    $comp = $db.b2b.$companyId
                    $comp.plan = $body.plan
                    $comp.themeColor = $body.themeColor
                    $comp.habilitarPrecios = $body.habilitarPrecios
                    $comp.habilitarExamenes = $body.habilitarExamenes
                    Save-DB $db
                    Send-JSON $response @{ success = $true }
                } else {
                    Send-JSON $response @{ error = "Compañía no encontrada" } 404
                }
            }

            # ROUTE: GET /api/admin/collaborators
            elseif ($path -eq "/api/admin/collaborators" -and $request.HttpMethod -eq "GET") {
                $email = Get-Cookie $request "user_email"
                $user = $db.users | Where-Object { $_.email -eq $email }
                if (-not $user -or ($user.rol -ne "administrador" -and $user.rol -ne "colaborador")) {
                    Send-JSON $response @{ error = "Acceso denegado" } 403
                    $response.Close()
                    continue
                }

                # Return list of users that have rol = colaborador or administrador
                $colabs = $db.users | Where-Object { $_.rol -eq "colaborador" -or $_.rol -eq "administrador" }
                Send-JSON $response $colabs
            }

            # ROUTE: POST /api/admin/collaborators
            elseif ($path -eq "/api/admin/collaborators" -and $request.HttpMethod -eq "POST") {
                $email = Get-Cookie $request "user_email"
                $user = $db.users | Where-Object { $_.email -eq $email }
                if (-not $user -or $user.rol -ne "administrador") {
                    Send-JSON $response @{ error = "Acceso denegado" } 403
                    $response.Close()
                    continue
                }

                $body = Get-BodyJSON $request
                
                $match = $db.users | Where-Object { $_.email -eq $body.email }
                if ($match) {
                    $match.rol = $body.rol
                } else {
                    $usersList = [System.Collections.ArrayList]::new()
                    foreach ($u in $db.users) { [void]$usersList.Add($u) }
                    [void]$usersList.Add(@{
                        email = $body.email
                        nombre = $body.nombre
                        apellido = $body.apellido
                        rol = $body.rol
                        avatar = $body.nombre.Substring(0, 1).ToUpper() + $body.apellido.Substring(0, 1).ToUpper()
                        b2bId = $null
                    })
                    $db.users = $usersList.ToArray()
                }

                Save-DB $db
                Send-JSON $response @{ success = $true }
            }

            # ROUTE: GET /api/admin/kpis
            elseif ($path -eq "/api/admin/kpis" -and $request.HttpMethod -eq "GET") {
                $email = Get-Cookie $request "user_email"
                $user = $db.users | Where-Object { $_.email -eq $email }
                # Block collaborators from viewing dashboard KPIs
                if (-not $user -or $user.rol -eq "estudiante" -or $user.rol -eq "colaborador") {
                    Send-JSON $response @{ error = "Acceso denegado. Permisos insuficientes." } 403
                    $response.Close()
                    continue
                }

                $totalLessons = $db.course.modulos.lecciones.Count
                $totalProgress = 0
                $studentCount = 0

                foreach ($stud in $db.students.PSObject.Properties) {
                    $studentCount++
                    $lecCompleted = $stud.Value.lecCompleted
                    $completedCount = 0
                    if ($lecCompleted) {
                        foreach ($prop in $lecCompleted.PSObject.Properties) {
                            if ($prop.Value) { $completedCount++ }
                        }
                    }
                    $pct = if ($totalLessons -gt 0) { [Math]::Round(($completedCount / $totalLessons) * 100) } else { 0 }
                    $totalProgress += $pct
                }

                $avgProgress = if ($studentCount -gt 0) { [Math]::Round($totalProgress / $studentCount) } else { 0 }
                $issuedCount = 0
                foreach ($stud in $db.students.PSObject.Properties) {
                    if ($stud.Value.passed) { $issuedCount++ }
                }

                $sumAttempts = 0
                foreach ($stud in $db.students.PSObject.Properties) {
                    $sumAttempts += $stud.Value.examAttempts
                }

                Send-JSON $response @{
                    totalStudents = $studentCount
                    averageProgress = $avgProgress
                    examsTaken = $sumAttempts
                    certificatesIssued = $issuedCount
                    studentList = @(
                        @{
                            nombre = "César Nieto Oré"
                            email = "psico.csar@gmail.com"
                            progreso = $avgProgress
                            nota = $db.students."psico.csar@gmail.com".bestScore
                            certificado = $db.students."psico.csar@gmail.com".certificateCode
                        }
                    )
                }
            }

            # ROUTE: POST /api/admin/lessons
            elseif ($path -eq "/api/admin/lessons" -and $request.HttpMethod -eq "POST") {
                $email = Get-Cookie $request "user_email"
                $user = $db.users | Where-Object { $_.email -eq $email }
                # Collaborators and Admin are both allowed to modify lessons!
                if (-not $user -or ($user.rol -ne "administrador" -and $user.rol -ne "colaborador")) {
                    Send-JSON $response @{ error = "Acceso denegado" } 403
                    $response.Close()
                    continue
                }

                $body = Get-BodyJSON $request
                $action = $body.action

                if ($action -eq "add") {
                    $newLec = @{
                        id = "lec-$(Get-Random)"
                        titulo = $body.titulo
                        contenido = $body.contenido
                        orden = 100
                        video_url = $body.video_url
                        esEnVivo = $body.esEnVivo
                        fechaProgramada = $body.fechaProgramada
                        recursos = @()
                    }
                    $mod = $db.course.modulos | Where-Object { $_.id -eq $body.moduloId }
                    if ($mod) {
                        $lecsList = [System.Collections.ArrayList]::new()
                        if ($mod.lecciones) { foreach ($l in $mod.lecciones) { [void]$lecsList.Add($l) } }
                        [void]$lecsList.Add($newLec)
                        $mod.lecciones = $lecsList.ToArray()
                    }
                }
                elseif ($action -eq "edit") {
                    $lecId = $body.lessonId
                    foreach ($m in $db.course.modulos) {
                        $match = $m.lecciones | Where-Object { $_.id -eq $lecId }
                        if ($match) {
                            $match.titulo = $body.titulo
                            $match.contenido = $body.contenido
                            $match.video_url = $body.video_url
                            $match.esEnVivo = $body.esEnVivo
                            $match.fechaProgramada = $body.fechaProgramada
                            
                            if ($m.id -ne $body.moduloId) {
                                $m.lecciones = @($m.lecciones | Where-Object { $_.id -ne $lecId })
                                $newMod = $db.course.modulos | Where-Object { $_.id -eq $body.moduloId }
                                $newModLecs = [System.Collections.ArrayList]::new()
                                if ($newMod.lecciones) { foreach ($l in $newMod.lecciones) { [void]$newModLecs.Add($l) } }
                                [void]$newModLecs.Add($match)
                                $newMod.lecciones = $newModLecs.ToArray()
                            }
                            break
                        }
                    }
                }
                elseif ($action -eq "delete") {
                    $lecId = $body.lessonId
                    foreach ($m in $db.course.modulos) {
                        $m.lecciones = @($m.lecciones | Where-Object { $_.id -ne $lecId })
                    }
                }

                Save-DB $db
                Send-JSON $response @{ success = $true }
            }

            # ROUTE: POST /api/course/buy
            elseif ($path -eq "/api/course/buy" -and $request.HttpMethod -eq "POST") {
                $body = Get-BodyJSON $request
                $courseId = $body.courseId
                
                $item = $db.catalog | Where-Object { $_.id -eq $courseId }
                if ($item) {
                    $item.estado = "adquirido"
                    Save-DB $db
                    Send-JSON $response @{ success = $true }
                } else {
                    Send-JSON $response @{ error = "Curso no encontrado" } 404
                }
            }

            else {
                Send-JSON $response @{ error = "Ruta API no encontrada" } 404
            }

            $response.Close()
            continue
        }

        # Serve static assets
        if ($path -eq "/" -or $path -eq "") {
            $path = "/index.html"
        }

        $path = [System.Uri]::UnescapeDataString($path)
        $cleanPath = $path.Replace("../", "").Replace("..\", "")
        $localFile = Join-Path $currentDir.Path $cleanPath

        if (Test-Path $localFile -PathType Leaf) {
            $bytes = [System.IO.File]::ReadAllBytes($localFile)
            $ext = [System.IO.Path]::GetExtension($localFile).ToLower()
            
            $contentType = switch ($ext) {
                ".html" { "text/html; charset=utf-8" }
                ".css"  { "text/css; charset=utf-8" }
                ".js"   { "application/javascript; charset=utf-8" }
                ".json" { "application/json; charset=utf-8" }
                ".png"  { "image/png" }
                ".jpg"  { "image/jpeg" }
                ".jpeg" { "image/jpeg" }
                ".svg"  { "image/svg+xml" }
                default { "application/octet-stream" }
            }

            $response.ContentType = $contentType
            $response.ContentLength64 = $bytes.Length
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
            
            Write-Host "$(Get-Date -Format 'HH:mm:ss') - 200 OK - $path"
        } else {
            $response.StatusCode = 404
            $errBytes = [System.Text.Encoding]::UTF8.GetBytes("404 File Not Found")
            $response.ContentType = "text/plain; charset=utf-8"
            $response.ContentLength64 = $errBytes.Length
            $response.OutputStream.Write($errBytes, 0, $errBytes.Length)
            
            Write-Host "$(Get-Date -Format 'HH:mm:ss') - 404 Not Found - $path" -ForegroundColor Yellow
        }
    } catch {
        Write-Host "$(Get-Date -Format 'HH:mm:ss') - Error: $_" -ForegroundColor Red
        if ($null -ne $response) {
            try { $response.Close() } catch {}
        }
    } finally {
        if ($null -ne $response) {
            $response.Close()
        }
    }
}
