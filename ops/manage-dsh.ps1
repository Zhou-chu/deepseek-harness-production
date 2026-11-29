param([ValidateSet('Start','Stop','Restart','Status')][string]$Action = 'Status')
$ErrorActionPreference = 'Stop'
$base = 'E:\DeepSeekHarness-3199'
$taskName = 'DSH-User-Service'
function Get-OwnedService {
    $dispatch = Get-Content "$base\service-dispatch.json" -Raw | ConvertFrom-Json
    $process = Get-CimInstance Win32_Process -Filter "ProcessId=$($dispatch.pid)"
    if ($null -eq $process) { return }
    if ([string]::IsNullOrWhiteSpace($process.CommandLine)) {
        $exiting = Get-Process -Id $dispatch.pid -ErrorAction SilentlyContinue
        if ($null -eq $exiting -or $exiting.WaitForExit(3000)) { return }
    }
    $birth = ([datetime]$dispatch.birthUtc).ToUniversalTime()
    if ($process.CommandLine -cne $dispatch.argv -or [math]::Abs(($process.CreationDate.ToUniversalTime() - $birth).TotalMilliseconds) -gt 100) {
        throw 'Service identity mismatch; refusing to stop a different process.'
    }
    return $process
}
if ($Action -in 'Stop','Restart') {
    $owned = Get-OwnedService
    if ((Get-ScheduledTask -TaskName $taskName).State -eq 'Running') {
        Stop-ScheduledTask -TaskName $taskName
        for ($wait = 0; $wait -lt 10; $wait++) {
            if ($null -eq $owned) { break }
            if ($null -eq (Get-Process -Id $owned.ProcessId -ErrorAction SilentlyContinue)) { break }
            Start-Sleep -Milliseconds 500
        }
    }
    if ($null -ne $owned) {
        $current = Get-OwnedService
        if ($null -ne $current) { Stop-Process -Id $current.ProcessId }
    }
}
if ($Action -in 'Start','Restart') {
    if ($null -eq (Get-OwnedService)) { Start-ScheduledTask -TaskName $taskName }
    $ready = $false
    for ($attempt = 0; $attempt -lt 120; $attempt++) {
        try {
            $response = Invoke-WebRequest 'http://127.0.0.1:3199/' -TimeoutSec 2 -SkipHttpErrorCheck
            if ($response.StatusCode -in 200,401,403) { $ready = $true; break }
        } catch {}
        Start-Sleep -Seconds 1
    }
    if (-not $ready) { throw "DSH did not become ready. See $base\logs\task-launcher.log and logs\service-*.err.log" }
}
$owned = Get-OwnedService
[pscustomobject]@{Task=(Get-ScheduledTask -TaskName $taskName).State; ServicePID=$owned.ProcessId; Running=($null -ne $owned)}
