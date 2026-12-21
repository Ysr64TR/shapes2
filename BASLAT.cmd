@echo off
chcp 65001 >nul
echo Sekil-Ciz: http://127.0.0.1:4176
echo Sunucu acikken bu adresi tarayicida acin.
call "%~dp0NODE_CALISTIR.cmd" server.cjs
