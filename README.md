# AutoSalon AI · Web del proyecto (Práctica 3)

Web estática multipágina (HTML + CSS + JavaScript puro). No necesita base de datos, Node ni dependencias.

## Estructura

```
autosalon-ai/
├── index.html          # Inicio (presentación y acceso a los apartados)
├── mercado.html        # Análisis de mercado
├── solucion.html       # Propuesta de solución
├── prototipo.html      # Demo interactiva + vídeo
├── viabilidad.html     # Viabilidad, legal, Kit Digital e implantación
├── como-se-hizo.html   # Explicación técnica + código de la demo
├── contacto.html       # Formulario de contacto
├── css/style.css       # Estilos comunes
├── js/agent.js         # Motor de conversación de la demo (reglas, sin IA real)
├── js/demo.js          # Interfaz de la demo (solo prototipo.html)
├── js/contact.js       # Formulario (solo contacto.html)
├── js/nav.js           # Menú desplegable (☰) en el móvil
├── media/AutoSalon_AI_demo_video.mp4          # Grabación de la demo (prototipo.html)
├── media/AutoSalon_AI_video_presentacion.mp4  # Vídeo de presentación (index.html)
├── server.py           # Servidor local opcional (Python 3)
└── README.md
```

## Cómo ejecutarla en local

Elige UNA opción. Todas se ejecutan desde dentro de la carpeta `autosalon-ai/`.

**Opción 1 · Python 3** (la más simple)
```
python3 server.py          # en Windows: python server.py
```
Abre http://localhost:8000 (se abre solo). Otro puerto: `python3 server.py 9000`.

**Opción 2 · Node.js**
```
npx serve .
```

**Opción 3 · XAMPP / WAMP / MAMP / Apache**
Copia la carpeta `autosalon-ai` en `htdocs` (XAMPP) o `www` (WAMP) y abre
http://localhost/autosalon-ai/

**Opción 4 · VS Code**
Instala la extensión *Live Server*, clic derecho sobre `index.html` → *Open with Live Server*.

## Demo interactiva

En `prototipo.html` la persona puede escribir al asistente (o pulsar sugerencias). En el canal «Llamada» puede usar el micrófono y la voz del asistente; el reconocimiento de voz depende del navegador (Chrome funciona bien) y necesita `localhost` o HTTPS. El asistente usa reglas, no IA real.

## Vídeo de presentación

La portada (`index.html`) reproduce `media/AutoSalon_AI_video_presentacion.mp4`. Es el vídeo exportado desde invideo: descárgalo y guárdalo con ese nombre exacto en la carpeta `media/`. Si falta, la portada muestra un aviso.

## Notas

- Para añadir un apartado nuevo, copia una página existente, cambia su contenido y añade el enlace en el menú de todas las páginas.
- También puede abrirse con doble clic en `index.html`, pero lo recomendable es un servidor local.
- Si el vídeo no avanza al pulsar en la barra de progreso (pasa a veces en Safari con `server.py`), usa la opción 2, 3 o 4: soportan *range requests*.
- Para publicarla en un hosting, sube la carpeta completa tal cual (GitHub Pages, Netlify, hosting con FTP...).
- Para cambiar los guiones de la demo, edita las listas `chat` y `call` en `js/demo.js` (ejemplo guionizado); para cambiar cómo conversa el asistente (servicios, horario, respuestas) edita `js/agent.js`.
- El formulario de contacto es solo visual; para que envíe mensajes reales hay que conectarlo a un servicio (Formspree, un script PHP...).
