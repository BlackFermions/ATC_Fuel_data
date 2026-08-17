# Manual de Supervisor

## Introducción

Este manual explica las tareas clave para supervisores: revisar y aprobar solicitudes, verificar registros de combustible y usar las herramientas del panel para tomar decisiones basadas en las gráficas y reportes.

## Resumen rápido

- Inicie sesión y acceda al `Panel de supervisor`.
- Revise la lista de `Solicitudes` y el `Historial` de registros.
- Use las gráficas del panel para detectar patrones de consumo y anomalías.

## 1. Acceso y panel principal

1. Ingrese con su usuario y contraseña.
2. El panel muestra un resumen: solicitudes pendientes, gráficos clave y alertas.

![Panel de supervisor](images/20-supervisor-panel.png)

## 2. Flujo de revisión de solicitudes

1. Abra `Solicitudes`.

   ![Lista de solicitudes](images/21-solicitudes-lista.png)

2. Para cada solicitud revise:
   - Conductor y vehículo.
   - Monto solicitado y comprobantes adjuntos.
   - Motivo y observaciones previas.

   ![Detalle de solicitud](images/22-solicitud-detalle.png)

3. Opciones:
   - `Aprobar`: marca la solicitud como aprobada.
   - `Rechazar`: indique motivo o corrección necesaria.
   - `Agregar observación`: deje instrucciones al conductor.

   ![Solicitud aprobada](images/23-solicitud-aprobada.png)


## 3. Ver y validar registros de combustible

1. Abra `Historial` o `Registros`.

   ![Lista de registros](images/28-registros-lista.png)

2. Verifique que:
   - El kilometraje final sea mayor o igual al inicial.
   - El consumo y monto sean coherentes con la distancia recorrida.
   - Los recibos adjuntos coincidan con el monto declarado.

   ![Validación de registro](images/29-registros-validacion.png)

3. Si detecta discrepancias, agregue una observación o marque para revisión.

   ![Agregar observación](images/30-agregar-observacion.png)
En el panel de supervisor encontrará varias gráficas útiles. A continuación se explica cada una y cómo interpretarla:

### Consumo por vehículo (línea o barras)
Muestra litros consumidos por vehículo en el tiempo.
- Uso: detectar vehículos con consumo inusualmente alto.
- Acción: revisar historial y recibos del vehículo con picos.

![Gráfica de consumo por vehículo](images/24-grafica-consumo-vehiculo.png)

### Costo por kilómetro (línea)
Muestra el promedio de costo por km en períodos.
- Uso: evaluar eficiencia y cambios en precios o consumo.
- Acción: investigar si hay subidas repentinas o errores en kilometraje.

![Gráfica de costo por km](images/25-grafica-costo-km.png)

### Solicitudes pendientes (contador / barras)
Número de solicitudes por estado.
- Uso: priorizar aprobaciones y ver carga de trabajo.
- Acción: aplicar filtros para procesar las solicitudes más antiguas o de mayor monto.

![Gráfica de solicitudes pendientes](images/26-grafica-solicitudes-pendientes.png)

### Histograma de montos solicitados
Distribución de montos solicitados.
- Uso: identificar solicitudes fuera de rango típico (posibles errores o fraudes).
- Acción: revisar manualmente solicitudes muy por encima del promedio.

![Histograma de montos](images/27-grafica-histograma-montos.png)
- Cruce datos de fechas con eventos (mantenimiento, viajes largos) para entender variaciones.

## 5. Exportar y reportes

- Puede exportar listados y reportes para auditoría (si la opción está habilitada).
- Use filtros para limitar el período y los vehículos antes de exportar.

## 6. Auditoría y trazabilidad

- Cada registro y solicitud guarda quién lo creó y cuándo.
- Revise observaciones y el historial de cambios en caso de disputas.

## 7. Buenas prácticas para supervisores

- Revisar solicitudes diariamente para evitar acumulación.
- Comprobar documentos anexos antes de aprobar montos.
- Usar las gráficas para tomar decisiones basadas en datos.

## 8. Preguntas frecuentes (FAQ)

- ¿Qué hago si detecto una anomalía en consumo?
   - Abra el historial del vehículo, revise recibos y contacte al conductor para aclaración.
- ¿Puedo devolver una aprobación?
   - Depende de la configuración del sistema; en caso necesario, contacte al administrador.

## 9. Solución de problemas

- No aparecen las gráficas: verificar conexión de datos o permisos de usuario.
- Datos inconsistentes: revisar registros de origen y las observaciones asociadas.

## 10. Contacto y soporte

Si necesita ayuda técnica o administrar permisos:

- Correo: soporte@empresa.example (reemplazar por la dirección real).
- Teléfono: +56 9 0000 0000.

---

Se recomienda añadir capturas o ejemplos de las gráficas en `docs/images/` para facilitar la interpretación del personal.
