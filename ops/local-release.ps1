param([switch]$UseInstalledDependencies)

$ErrorActionPreference = 'Stop'
$repo = 'Zhou-chu/deepseek-harness-production'
$root = Split-Path $PSScriptRoot -Parent
Set-Location -LiteralPath $root

function Invoke-Checked([string]$Command, [string[]]$Arguments) {
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Release command failed ($Command)" }
}

if (git status --porcelain) { throw 'The local release must start from a clean commit' }
$sha = git rev-parse HEAD
if ($sha -ne (gh api "repos/$repo/git/ref/heads/main" --jq '.object.sha')) { throw 'Local HEAD differs from GitHub main' }
if (-not $UseInstalledDependencies) {
    Invoke-Checked 'npm.cmd' @('ci','--ignore-scripts','--no-audit')
    Invoke-Checked 'npm.cmd' @('ci','--prefix','runtime','--ignore-scripts','--no-audit')
    Invoke-Checked 'npx.cmd' @('playwright','install','chromium')
}
Invoke-Checked 'python' @('ops/materialize.py','runtime')
Invoke-Checked 'python' @('ops/bundle.py',$sha,'release/desktop.zip')
Invoke-Checked 'npm.cmd' @('test')
Invoke-Checked 'python' @('-m','unittest','discover','-s','tests','-p','test_desktop.py')
Invoke-Checked 'npm.cmd' @('run','e2e')
if ((git rev-parse HEAD) -ne $sha -or (git status --porcelain) -or $sha -ne (gh api "repos/$repo/git/ref/heads/main" --jq '.object.sha')) {
    throw 'Source changed during validation'
}
$tag = "desktop-$sha"
Invoke-Checked 'gh' @('release','create',$tag,'release/desktop.zip','--repo',$repo,'--target',$sha,'--title',"Desktop release $sha",'--notes','Validated on the desktop with module checks and Playwright.')
Invoke-Checked 'gh' @('api',"repos/$repo/statuses/$sha",'-f','state=success','-f','context=desktop/local-ci','-f','description=Module and Playwright checks passed','--jq','.state')
