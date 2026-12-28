@echo off
rem Builds marvis-glass.exe with the C++ tools of Visual Studio 2022. install.mjs uses the program as it lies here.
rem   build.cmd shaders     also builds liquid.hlsl again
rem WINRT_NO_SOURCE_LOCATION keeps the folder it was built in out of the program.
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul 2>nul
cd /d "%~dp0"
if "%~1"=="shaders" for %%e in (ps:ps fine:fine differs:differs inked:inked) do for /f "tokens=1,2 delims=:" %%a in ("%%e") do fxc /nologo /T ps_5_0 /E %%a /O3 /Vn g_liquid_%%b /Fh shader\%%b.h liquid.hlsl | findstr /i "error warning"
if "%~1"=="shaders" fxc /nologo /T vs_5_0 /E vs /O3 /Vn g_liquid_vs /Fh shader\vs.h liquid.hlsl | findstr /i "error warning"
if "%~1"=="try" (
  cl /nologo /std:c++20 /EHsc /O2 /MT /DUNICODE /D_UNICODE /DNOMINMAX /DWINRT_NO_SOURCE_LOCATION /DGLASS_TRY /I"%~2" glass.cpp /Fe:"%~2\glass-try.exe" /Fo:"%~2\glass-try.obj" | findstr /i "error warning"
) else (
  cl /nologo /std:c++20 /EHsc /O2 /MT /DUNICODE /D_UNICODE /DNOMINMAX /DWINRT_NO_SOURCE_LOCATION glass.cpp /Fe:marvis-glass.exe /Fo:"%TEMP%\marvis-glass.obj" /link /OPT:REF /OPT:ICF /MANIFEST:EMBED | findstr /i "error warning"
)
