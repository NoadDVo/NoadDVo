@echo off
rem Don dep thu muc du an NoadDVo: chuyen cac file/thu muc khong can thiet vao Thung rac (khoi phuc duoc).
cd /d "%~dp0"
echo Cac muc sau se duoc chuyen vao Thung rac:
echo   check-error.mjs
echo   scratch.js
echo   script.cjs
echo   linearTrims.ts
echo   implementation_plan.md
echo   vite-dev.err
echo   vite-dev.log
echo   xoa-5-file-cu.cmd
echo   src\core\tools\ReflectLineTool.ts
echo   src\core\tools\ReflectPointTool.ts
echo   src\core\tools\RotatePointTool.ts
echo   src\core\tools\DilatePointTool.ts
echo   src\core\tools\TranslateVectorTool.ts
echo   src\features\steps\StepsPanel.tsx
echo   puppeteer-test
echo   EXAMPLE
echo   .tmp
echo   dist
echo.
choice /c YN /m "Tiep tuc"
if errorlevel 2 goto :eof
powershell -NoProfile -ExecutionPolicy Bypass -Command "Add-Type -AssemblyName Microsoft.VisualBasic; $n=0; foreach($p in @('check-error.mjs','scratch.js','script.cjs','linearTrims.ts','implementation_plan.md','vite-dev.err','vite-dev.log','xoa-5-file-cu.cmd','src\core\tools\ReflectLineTool.ts','src\core\tools\ReflectPointTool.ts','src\core\tools\RotatePointTool.ts','src\core\tools\DilatePointTool.ts','src\core\tools\TranslateVectorTool.ts','src\features\steps\StepsPanel.tsx','puppeteer-test','EXAMPLE','.tmp','dist')){ if(Test-Path -LiteralPath $p){ $full=(Resolve-Path -LiteralPath $p).Path; if(Test-Path -LiteralPath $p -PathType Container){[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($full,'OnlyErrorDialogs','SendToRecycleBin')} else {[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($full,'OnlyErrorDialogs','SendToRecycleBin')}; Write-Host ('  da chuyen vao Thung rac: ' + $p); $n++ } }; Write-Host ''; Write-Host ('Xong: ' + $n + ' muc.')"
pause
(goto) 2>nul & del "%~f0"
