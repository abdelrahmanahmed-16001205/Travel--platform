# Prepares this laptop to host the app for the evaluation.
# It points the frontend at this machine's LAN address and lets the backend
# accept requests from the other laptops.
#
# Run from the repository root:
#   powershell -ExecutionPolicy Bypass -File scripts\setup-host.ps1
# Run it again after a restart if the Wi-Fi address changed.

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path (Join-Path $root 'backend'))) {
  throw 'Run this script from the repository (scripts\setup-host.ps1).'
}

# Prefer the interface that carries the default route (Wi-Fi or Ethernet).
$route = Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue |
  Where-Object { $_.NextHop -ne '0.0.0.0' } |
  Sort-Object RouteMetric |
  Select-Object -First 1
if (-not $route) {
  throw 'No default route found. Connect to Wi-Fi or Ethernet first.'
}

$addresses = @(Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $route.InterfaceIndex -ErrorAction SilentlyContinue)
if (-not $addresses.Count) {
  throw "No IPv4 address on interface $($route.InterfaceIndex)."
}
$ip = $addresses[0].IPAddress
$apiUrl = "http://${ip}:3001/api"
$webUrl = "http://${ip}:3000"

function Set-EnvValue {
  param([string]$Path, [string]$Key, [string]$Value)
  $lines = if (Test-Path $Path) { @([IO.File]::ReadAllLines($Path)) } else { @() }
  $found = $false
  $out = @(foreach ($line in $lines) {
    if ($line -match "^\s*$([regex]::Escape($Key))\s*=") { $found = $true; "$Key=$Value" } else { $line }
  })
  if (-not $found) { $out += "$Key=$Value" }
  $encoding = New-Object System.Text.UTF8Encoding($false)
  [IO.File]::WriteAllText($Path, (($out -join "`r`n") + "`r`n"), $encoding)
}

Set-EnvValue -Path (Join-Path $root 'backend\.env') -Key 'CORS_ORIGIN' -Value '*'
Set-EnvValue -Path (Join-Path $root 'frontend\.env.local') -Key 'NEXT_PUBLIC_API_URL' -Value $apiUrl

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent())
$elevated = $isAdmin.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if ($elevated) {
  foreach ($port in 3000, 3001) {
    $name = "Travel Platform $port"
    if (-not (Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue)) {
      New-NetFirewallRule -DisplayName $name -Direction Inbound -Protocol TCP -LocalPort $port -Action Allow | Out-Null
      Write-Host "Firewall: allowed inbound TCP $port"
    } else {
      Write-Host "Firewall: TCP $port already allowed"
    }
  }
} else {
  Write-Host 'Firewall: not elevated. Allow "Node.js" when Windows prompts, or rerun this script as Administrator.'
}

Write-Host ''
Write-Host "Host address : $ip"
Write-Host "Share this   : $webUrl"
Write-Host "API URL      : $apiUrl"
Write-Host ''
Write-Host 'Next:'
Write-Host '  1. backend  : npm run start:dev'
Write-Host '  2. frontend : npm run dev -- -H 0.0.0.0'
Write-Host "  3. other laptops open $webUrl"
