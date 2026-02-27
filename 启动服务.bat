@echo off
chcp 65001 >nul
echo ================================================
echo   会员管理系统 SaaS版 - 本地启动
echo ================================================
echo.

cd /d "%~dp0"

echo 正在检查Node.js...
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [错误] 未检测到Node.js，请先安装Node.js
    echo 下载地址: https://nodejs.org/
    pause
    exit /b 1
)

echo 正在安装依赖...
call npm install --silent

echo.
echo ================================================
echo   系统启动中...
echo ================================================
echo   访问地址: http://localhost:3000
echo   默认账号: admin / admin123
echo   请登录后立即修改密码！
echo ================================================
echo.

start http://localhost:3000
node server.js
