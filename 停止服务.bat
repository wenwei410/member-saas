@echo off
echo 正在停止服务...
taskkill /f /im node.exe 2>nul
echo 服务已停止
pause
