# Stage only website + docs. Prefer: python scripts/stage_website_repo.py
Set-Location (Split-Path $PSScriptRoot -Parent)
python scripts/stage_website_repo.py
