@echo off
REM Compila los manuales LaTeX a PDF si tiene MiKTeX o TeX Live instalado.
cd /d "%~dp0"
if exist manual-usuario.tex pdflatex -interaction=nonstopmode manual-usuario.tex
if exist manual-supervisor.tex pdflatex -interaction=nonstopmode manual-supervisor.tex
echo Compilación completada.
