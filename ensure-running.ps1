# Arranca el backend del Job Analyzer si no esta respondiendo.
# Idempotente: si /api/health ya contesta 200, no hace nada y sale.
# Lo invoca la tarea programada "JobAnalyzer Backend" al iniciar sesion y cada 5 minutos.

$raiz    = 'D:\rodri\projects\jobanalyzer'
$datos   = Join-Path $raiz 'backend\data'
$python  = Join-Path $raiz 'backend\venv\Scripts\pythonw.exe'
$arranques = Join-Path $datos 'backend-arranques.log'
$salida  = Join-Path $datos 'uvicorn.out.log'
$errores = Join-Path $datos 'uvicorn.err.log'

function Registrar($texto) {
    "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $texto" | Add-Content -Path $arranques -Encoding utf8
}

# Si ya responde, no hay nada que hacer. No se registra nada para no llenar el log.
try {
    $r = Invoke-WebRequest -Uri 'http://127.0.0.1:8000/api/health' -TimeoutSec 5 -UseBasicParsing -ErrorAction Stop
    if ($r.StatusCode -eq 200) { exit 0 }
} catch { }

# Se guarda el stderr del arranque anterior antes de pisarlo: si el proceso murio
# por una excepcion, el traceback esta ahi y es lo unico que queda de la caida.
if (Test-Path $errores) {
    Move-Item -Path $errores -Destination (Join-Path $datos 'uvicorn.err.prev.log') -Force
}

Registrar 'no respondia, arrancando uvicorn'

Start-Process -FilePath $python `
    -ArgumentList '-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000' `
    -WorkingDirectory (Join-Path $raiz 'backend') `
    -RedirectStandardOutput $salida `
    -RedirectStandardError $errores

Start-Sleep -Seconds 8

try {
    $r = Invoke-WebRequest -Uri 'http://127.0.0.1:8000/api/health' -TimeoutSec 5 -UseBasicParsing -ErrorAction Stop
    if ($r.StatusCode -eq 200) { Registrar 'arranco bien' } else { Registrar "respondio $($r.StatusCode)" }
} catch {
    Registrar "no levanto, revisar uvicorn.err.log: $($_.Exception.Message)"
}
