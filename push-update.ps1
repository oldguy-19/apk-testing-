param(
    [Parameter(Mandatory=$true)]
    [string]$Message
)

Write-Host "`n🚀 Pushing update: '$Message'`n" -ForegroundColor Cyan

git add .
git commit -m $Message
git push

if ($LASTEXITCODE -eq 0) {
    Write-Host "`n✅ Pushed! GitHub is building your new APK now." -ForegroundColor Green
    Write-Host "📦 Download it in ~3 mins at:" -ForegroundColor Yellow
    Write-Host "   https://github.com/oldguy-19/apk-testing-/actions`n" -ForegroundColor White
} else {
    Write-Host "`n❌ Push failed. Check your connection or credentials.`n" -ForegroundColor Red
}
