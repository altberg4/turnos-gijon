# Turnos Gijón

App web de turnos para maquinistas de la residencia de Gijón.

- La web publicada está en la rama `gh-pages`: https://altberg4.github.io/turnos-gijon/
- Esta rama (`main`) guarda el código fuente.

## Cómo se genera

```
python3 build.py
```

Genera `index.html` (versión para Claude) y `solo/index.html` (versión para compañeros, la que se publica en `gh-pages`).

- `src/engine.js`: lectura de PDFs y reglas (jornada, conducción continuada, refrigerio).
- `src/app.js`: la app (calendario, día, resumen, datos).
- `src/semanal.js`: semanal compartido cifrado (AES-GCM, contraseña de grupo).
- `src/export.js`: exportar a calendario.
- `grafico.slim.json`: gráfico de tareas incluido (en vigor desde 23/03/2026).

No hay datos personales en este repositorio. El semanal publicado va cifrado.
