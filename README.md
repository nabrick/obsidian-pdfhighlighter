![Version](https://img.shields.io/badge/version-1.0.0-lightgrey.svg)
![License](https://img.shields.io/badge/license-MIT-lightgrey.svg)
![Status](https://img.shields.io/badge/status-active-lightgrey.svg)

# PdfHighlighter for Obsidian
Plugin para Obsidian que permite resaltar texto en PDFs y guardar las anotaciones como archivos `.highlights.md` dentro de tu vault.

## Características
- Resaltado de texto directamente sobre el visor de PDFs de Obsidian
- **4 colores** de resaltado: Amarillo, Verde, Azul y Rosa
- Añade **notas** a cada resaltado
- Los resaltados se guardan en un archivo `nombre.highlights.md` junto al PDF — **encriptable**
- Panel lateral con todos los resaltados del PDF activo
- Indicador visual de color y número de página por cada resaltado
- Click en un resaltado del panel → **navega a esa página** automáticamente
- Edita o elimina resaltados desde el panel lateral o con clic derecho sobre el PDF
- **Limpieza automática** de archivos `.highlights.md` huérfanos al cargar el plugin
- Interfaz adaptada al tema de Obsidian (claro y oscuro)

## Instalación

### Método manual (GitHub)

1. Descarga este repositorio como `.zip`
2. Extrae el contenido
3. Copia la carpeta `PdfHighlighter-plugin` dentro de:

```
<tu-vault>/.obsidian/plugins/
```

4. Abre Obsidian → *Settings* → *Community plugins*
5. Activa **PdfHighlighter**

> Asegúrate de tener activados los *Community plugins*.

## Uso

1. Abre un PDF en Obsidian
2. Haz clic en el icono ✍️ del ribbon para activar el modo resaltado
3. Selecciona texto en el PDF y pulsa el botón **✍️ Resaltar**
4. Escribe una nota opcional y elige un color
5. El resaltado queda guardado y visible en el panel lateral
6. Clic derecho sobre un resaltado para eliminarlo
7. Pulsa de nuevo el icono ✍️ para desactivar el modo

## Formato del archivo `.highlights.md`

Cada PDF genera su propio archivo de anotaciones:

```
# Resaltados de paper.pdf

```json
[
  {
    "id": "uuid",
    "page": 2,
    "text": "texto resaltado",
    "color": "#fbbf24",
    "note": "nota opcional",
    "coords": { "x": 0.1, "y": 0.2, "width": 0.4, "height": 0.02 },
    "timestamp": "2026-03-08T12:00:00.000Z"
  }
]
```

## Estructura del proyecto
```
PdfHighlighter-plugin/
├── main.js
├── manifest.json
├── package.json
└── styles.css
```

## ¿Para quién es?
- Investigadores y estudiantes que leen papers en PDF dentro de Obsidian
- Personas que quieren mantener sus anotaciones como archivos `.md` portables y encriptables
- Usuarios que combinan lectura y toma de notas en un mismo entorno

## Licencia
Este proyecto está bajo licencia **MIT**

## Contribuciones
Pull requests y mejoras son bienvenidas