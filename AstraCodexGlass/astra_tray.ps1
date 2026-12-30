# Compatibility launcher. The guardian owns the studio and mouse controls.
[CmdletBinding()]param([int]$WaitForCodex=0)
& (Join-Path $PSScriptRoot 'astra_pipe_host.ps1') -OuterWatch -ShowStudio
