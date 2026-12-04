' Corre ensure-running.ps1 sin abrir ninguna ventana.
' Lo invoca la tarea programada "JobAnalyzer Backend": powershell.exe directo parpadea aunque lleve -WindowStyle Hidden.
Set sh = CreateObject("WScript.Shell")
sh.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -File ""D:\rodri\projects\jobanalyzer\ensure-running.ps1""", 0, False
