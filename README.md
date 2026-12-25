# EstudioApp — Gestor Personal de Materias con Gemini API

Aplicación web en Next.js para organizar bibliografía de cualquier materia universitaria o de profesorado (`.pdf`, `.pptx`, `.docx`, `.zip`), clasificar archivos automáticamente según el programa oficial, generar integradores fieles sin invención, mapas conceptuales verticales interactivos, hoja de ruta para examen oral libre y chatear con un tutor contextual controlando tu consumo exacto de tokens de Gemini.

## Uso local (persistente en tu PC)
1. Hacé doble clic en **`Iniciar_EstudioApp.bat`** (o ejecutá `npm install && npm run dev`).
2. Abrí `http://localhost:3000`.
3. Ingresá tu clave de [Google AI Studio](https://aistudio.google.com/apikey) desde **Configurar Gemini API Key** (se guarda únicamente en `.env.local`, ignorado por Git).
4. Todos tus datos persisten localmente en `data/estudio.db` y `data/uploads/`.

## Uso en Vercel (Modo seguro Bring-Your-Own-Key)
- No requiere guardar claves privadas en el repositorio ni compartir tu clave con otros visitantes.
- Cada usuario pega su propia API Key desde **Configurar Gemini API Key**, que se almacena únicamente en una cookie `HttpOnly` privada de su propio navegador.
- El almacenamiento SQLite en Vercel usa `/tmp` temporal de sesión; para persistencia definitiva en disco usá la app localmente.

## Modelos Gemini configurados
- **`gemini-3.5-flash-lite`** (rápido y económico, plan gratuito): ideal para analizar programas, clasificar múltiples PDFs/PPTX y consultas rápidas.
- **`gemini-3.5-flash`** (profundo, plan gratuito): ideal para redactar integradores, mapas conceptuales y hojas de ruta de examen oral libre.
- Opcionalmente podés elegir `gemini-pro-latest` o `gemini-3.1-pro-preview` si activás facturación en tu proyecto de Google Cloud.
