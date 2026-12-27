# Estadística de bolsillo

Web app (PWA) para estudiar Estadística desde el móvil. Sin dependencias ni compilación.

## Publicarla con GitHub Pages (para usarla sin conexión)
1. Sube todos los archivos de esta carpeta a la raíz de un repositorio público.
2. GitHub > Settings > Pages > Source: «Deploy from a branch», rama `main`, carpeta `/ (root)`.
3. En el iPhone abre la dirección en Safari, pulsa Compartir > Añadir a pantalla de inicio.
4. Ábrela una vez desde el icono con conexión y prueba después en modo avión.

Al cambiar un archivo, sube `VERSION` en `sw.js`.

## Diferencias conocidas con Minitab
- 2 Variances: solo el test F (normalidad). No Bonett ni Levene.
- 1 Proportion exacto bilateral: el p-valor puede diferir ligeramente.
- Regresión con categóricas de 3+ niveles: el ANOVA muestra cada indicadora por separado.
- Mann-Whitney no da el intervalo de confianza de la diferencia.
- Los valores se han contrastado con SciPy/statsmodels, no con Minitab.
