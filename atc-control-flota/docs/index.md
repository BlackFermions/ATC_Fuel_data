# Documentación del Proyecto ATC Fuel

Bienvenido a la documentación del sistema de control de combustible.

## Estructura propuesta

- `manual-usuario.md` — Manual de uso para conductores y usuarios normales.
- `manual-supervisor.md` — Manual de uso para supervisores y administradores.
- `manual-usuario.tex` — Versión LaTeX para generar PDF de usuario común.
- `manual-supervisor.tex` — Versión LaTeX para generar PDF de supervisores.
- `instalacion.md` — Instrucciones de instalación y configuración.
- `arquitectura.md` — Descripción general del frontend y backend.
- `api-backend.md` — Endpoints y flujo de datos entre frontend y PHP.

## Objetivo

Este proyecto permite:
- registrar el consumo de combustible y el estado diario de los vehículos.
- realizar solicitudes de dinero/presupuesto para combustible.
- gestionar aprobaciones y observaciones por parte de supervisores.

## Estructura de imágenes

Los manuales incluyen referencias a capturas de pantalla del sistema. Estas deben capturarse del entorno real y guardarse en `docs/images/`. Consulte [docs/images/README.md](images/README.md) para ver la lista de imágenes requeridas y cómo capturarlas.
