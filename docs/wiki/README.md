# Borrador versionado de la Wiki de Vialtros

Estas páginas están redactadas para publicarse en la Wiki de GitHub del
repositorio `ORG-COMETA/Vialtros-V1`. Se mantienen aquí para revisarlas por Pull
Request y evitar que la Wiki pública se desvíe del proyecto.

## Publicación

La API pública de GitHub confirma que la función Wiki está habilitada. Sin
embargo, al preparar este borrador la dirección Git
`Vialtros-V1.wiki.git` responde *Repository not found*. Si aún ocurre después
de integrar este borrador a `Develop`, crea primero la página inicial desde la
pestaña **Wiki**; después:

1. Abre **Wiki** en el repositorio de GitHub y crea una primera página llamada
   `Home` con el contenido de [Home.md](Home.md).
2. Clona la Wiki con:

   ```bash
   git clone https://github.com/ORG-COMETA/Vialtros-V1.wiki.git
   ```

3. Copia las páginas `.md` (excepto este `README.md`) y `_Sidebar.md` de esta
   carpeta a la raíz del clon, conservando sus nombres.
4. Revisa los enlaces y publica con un commit en el repositorio de la Wiki.

La Wiki no debe contener credenciales, tokens, archivos `.env` ni datos
personales de usuarios. El contenido debe seguir apuntando a los documentos
técnicos del repositorio como fuente detallada.
