param([string]$Archive = 'source/home/.native-history/gtep-hot-24cee685')

$ErrorActionPreference = 'Stop'
$base = 'E:/DeepSeekHarness-3199/operations/github-cd'
$control = Join-Path $base 'controller'
$root = Split-Path $PSScriptRoot -Parent
$python = (Get-Command python.exe -ErrorAction Stop).Source
$identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
if ($Archive -notmatch '^source/home/\.native-history/[a-zA-Z0-9_-]+$') { throw 'Invalid archive path' }
if (-not (Test-Path -LiteralPath (Join-Path 'E:/DeepSeekHarness-3199' "$Archive/manifest.json"))) { throw 'Missing local archive' }
New-Item -ItemType Directory -Path "$control/ops", "$control/tests" -Force | Out-Null
foreach ($name in 'desktop.py','bundle.py','activity.mjs','production-probe.mjs','profile-rehearsal.py','sidebar-trace.mjs','isolated-browser.mjs','isolated-continue.mjs','sentry.mjs','warmup.mjs') {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination "$control/ops/$name" -Force
}
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'manage-dsh.ps1') -Destination 'E:/DeepSeekHarness-3199/manage-dsh.ps1' -Force
Copy-Item -LiteralPath "$root/tests/browser.mjs" -Destination "$control/tests/browser.mjs" -Force
Copy-Item -LiteralPath "$root/tests/request-metrics.mjs" -Destination "$control/tests/request-metrics.mjs" -Force
Copy-Item -LiteralPath "$root/tests/continue.mjs" -Destination "$control/tests/continue.mjs" -Force
Copy-Item -LiteralPath "$root/package.json", "$root/package-lock.json" -Destination $control -Force
$previous = if (Test-Path "$base/desktop.json") { Get-Content -LiteralPath "$base/desktop.json" -Raw | ConvertFrom-Json } else { $null }
$tools = @{python=$python}
foreach ($exe in 'gh','node') { $tools[$exe] = (Get-Command $exe -ErrorAction Stop).Source }
$pwsh = Get-Command pwsh -ErrorAction SilentlyContinue
if ($null -ne $pwsh) {
    $tools['pwsh'] = $pwsh.Source
} elseif ($previous -and $previous.tools -and $previous.tools.pwsh -and (Test-Path -LiteralPath $previous.tools.pwsh)) {
    $tools['pwsh'] = $previous.tools.pwsh
} else {
    $tools['pwsh'] = (Get-Command powershell.exe -ErrorAction Stop).Source
}
$fixture = if ($previous -and $previous.fixtureHome -and (Test-Path -LiteralPath $previous.fixtureHome)) {
    $previous.fixtureHome
} else {
    Join-Path (Split-Path $root -Parent) 'dsh-sidebar-real-20261129/home'
}
$allowLocal = if ($previous) { [bool]$previous.allowVerifiedLocalReleases } else { $true }
$settingsJson = @{gtepArchive=$Archive;tools=$tools;fixtureHome=$fixture;allowVerifiedLocalReleases=$allowLocal} | ConvertTo-Json -Depth 3
[IO.File]::WriteAllText("$base/desktop.json", $settingsJson + "`n", (New-Object System.Text.UTF8Encoding($false)))
& npm.cmd ci --prefix $control --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'Installing desktop controller dependencies failed' }
& $python -c 'import yaml'
if ($LASTEXITCODE -ne 0) {
    & $python -m pip install 'PyYAML==6.0.3'
    if ($LASTEXITCODE -ne 0) { throw 'Installing the production profile parser failed' }
}
$pythonw = Join-Path (Split-Path $python) 'pythonw.exe'
$runner = if (Test-Path -LiteralPath $pythonw) { $pythonw } else { $python }
$action = New-ScheduledTaskAction -Execute $runner -Argument "`"$control/ops/desktop.py`"" -WorkingDirectory $control
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5)
$principal = New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -Hidden -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
Register-ScheduledTask -TaskName 'DSH GitHub CD' -Action $action -Trigger $trigger -Principal $principal -Settings $settings `
    -Description 'Deploy tested main artifacts from the private Harness repository' -Force | Out-Null
Start-ScheduledTask -TaskName 'DSH GitHub CD'
Get-ScheduledTask -TaskName 'DSH GitHub CD' | Select-Object TaskName,State
