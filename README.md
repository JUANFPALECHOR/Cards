# English Learning

Plataforma web para estudiar vocabulario en inglés con conjuntos de estudio, flashcards,
cuestionarios y repetición espaciada (SRS).

- **Frontend:** Angular 21 (standalone, zoneless, Signals, Reactive Forms), SCSS, Poppins.
- **Backend gestionado:** Supabase (PostgreSQL + Auth) mediante `@supabase/supabase-js`.
- **Pruebas:** Vitest (`ng test`).

## Puesta en marcha

Requisitos: Node 24 LTS (recomendado; Node 25 funciona pero no es LTS) y npm.

```bash
npm install
npm start          # http://localhost:4200
npm test -- --watch=false
npm run build      # salida en dist/english-learning/browser
```

### Configuración de Supabase (una sola vez)

1. **Autenticación por correo y contraseña** (Dashboard → Authentication → Sign In / Providers):
   - _Email_ debe estar activado (lo está por defecto).
   - _Confirm email_: si está activo, quien se registre recibe un enlace y debe abrirlo antes de
     iniciar sesión (el correo integrado de Supabase tiene un límite muy bajo de envíos por hora).
     Para desarrollo puede desactivarse; la app funciona con ambas opciones.
   - **Desactivar _Allow anonymous sign-ins_**: las políticas RLS permiten el rol `authenticated`
     y los usuarios anónimos también lo usan, así que dejarlo activo permitiría crear cuentas
     sin pasar por el registro.
2. Las migraciones de [`supabase/migrations/`](supabase/migrations/) ya están aplicadas en el
   proyecto **Cards**. Para otro proyecto: `supabase link --project-ref <ref>` y `supabase db push`.
3. La URL y la **clave publicable** están en [`src/environments/environment.ts`](src/environments/environment.ts).

## Arquitectura

Organización por funcionalidades + Atomic Design para la interfaz.

```text
src/app/
  core/                    servicios únicos de la aplicación
    supabase/              cliente tipado, tipos generados, mapeo de errores
    auth/                  AuthService (signals), guards de rutas
    session/               id del usuario autenticado para los repositorios
    theme/  feedback/      tema claro/oscuro, toasts, confirmaciones
    models/                tipos compartidos (dirección de estudio)
  shared/
    ui/atoms|molecules|organisms   componentes visuales sin lógica de negocio
    layouts/               estructura (topbar, navegación móvil, capas globales)
    styles/                design tokens, temas, tipografía, mixins
    utils/                 texto, fechas, aleatoriedad, formularios
  features/<funcionalidad>/
    pages/                 pantallas (coordinan estado, datos y navegación)
    components/            componentes propios de la funcionalidad
    data/                  repositorios: única capa que habla con Supabase
    state/                 stores con Signals
    domain/                lógica pura y probada (sin Angular ni Supabase)
  dev/                     catálogo del sistema de diseño (/design-system, solo desarrollo)
```

Flujo de datos: **página → store (signals) → repositorio (supabase-js)**; las reglas de negocio
viven en `domain/` como funciones puras.

Navegación principal: **Inicio · Estudiar · Mis palabras · Progreso**. Además, en cualquier
pantalla: botón flotante **+ Palabra** (elige el conjunto en el mismo diálogo) y búsqueda rápida
con **Ctrl+K / ⌘K** (pantallas, conjuntos y palabras).

| Ruta                                                                            | Pantalla                                                            |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `/login`, `/registro`                                                           | Acceso (públicas)                                                   |
| `/inicio` (inicio)                                                              | Qué estudiar hoy: recomendación, meta diaria, racha, continuar      |
| `/estudiar` (`?set=`)                                                           | Lanzador de todos los modos: elige palabras y modo                  |
| `/estudiar/flashcards`, `/estudiar/cuestionario`                                | Flashcards y cuestionario con todo el vocabulario                   |
| `/estudiar/emparejar` (`?set=`)                                                 | Juego de emparejar (todo o un conjunto)                             |
| `/estudiar/ahorcado`, `/estudiar/lluvia`, `/estudiar/verdadero-falso` (`?set=`) | Juegos rápidos (no cambian el progreso; récord en tu cuenta)        |
| `/estudiar/historia` (`?plan=1`)                                                | Historia con tus palabras (IA) y su reto                            |
| `/bandeja`                                                                      | Bandeja: decide qué palabras nuevas aprender ya                     |
| `/sets`                                                                         | Mis palabras (conjuntos)                                            |
| `/sets/:setId`                                                                  | Conjunto: pestañas Palabras y Avance                                |
| `/sets/:setId/flashcards`                                                       | Flashcards de un conjunto                                           |
| `/sets/:setId/quiz`                                                             | Cuestionario                                                        |
| `/review` (`?mode=`, `?empezar=1`)                                              | Mi plan de hoy / Repaso inteligente / Mis dificultades / Aprendidas |
| `/progress`, `/progress/words`                                                  | Progreso (resumen, grupos, logros) y avance por palabra             |

Estados de una palabra: **Nueva → Aprendiendo → Casi aprendida → Aprendida** (más **Difícil**).

**Pistas antes de rendirse.** En flashcards y Repasar, «Pista» (tecla P) revela poco a poco la
primera letra, la frase de ejemplo (con la palabra oculta en ES→EN) y más letras. En el cuestionario:
letras en las escritas y 50/50 en las de opciones. Con pista, un acierto se registra como
**Me costó**, no como **La sabía**.

**El gato.** `app-cat-mascot` (`shared/ui/molecules`) es una marioneta: las piezas del dibujo
(`public/animations/gato.webp`) y la cara, trazada con curvas que se deforman, se mueven por separado en
un lienzo. Sin librerías ni servicios externos. Según `mood` tiene 8 rutinas de reposo, habla, canta,
duerme y reacciona de más de 15 maneras (celebra, saca un trofeo, se tapa la cara, hace pataleta…)
elegidas al azar sin repetir la última. Si lo tocas, protesta. La boca sigue el volumen de la palabra
que suena (`pronunciation/domain/voice-envelope.ts`).

`app-cat-companion` le suma el globo de texto en flashcards, Repasar y cuestionarios. `CatBanter` lleva
la conversación: recuerda los aciertos y fallos seguidos (presume cada 3, da ánimo tras 3 fallos), saluda
la primera tarjeta, avisa de la última y apura si pasan 18 s. El gato también sale en Inicio, resultados,
juegos, Historia, Música y «¡Estás al día!». Es decorativo: no cambia el progreso ni lo leen los lectores
de pantalla, se detiene fuera de pantalla y, con `prefers-reduced-motion`, cambia de postura sin animarse.

Para cambiarlo: las frases están en `cat-mascot/cat-lines.ts`; los movimientos, en `puppet/acts.ts`
(pistas `cuadro:valor`); `puppet/actor.ts` los enlaza y añade respiración, parpadeo y el vaivén de orejas
y bigotes, y `puppet/draw.ts` dibuja cada postura. Todos los ánimos se ven en `/design-system`.

**Truco para recordar (IA).** Al girar una flashcard, «Truco para recordar» pide a
`complete-vocabulary` (`kind: "mnemonic"`) una asociación divertida entre el sonido de la palabra y
su significado. Si ya hay uno guardado en las notas (línea `Truco: …`; también se reconoce el formato antiguo con emoji) se muestra sin gastar IA.
Guardarlo solo cambia las notas de esa palabra.

**Qué aprender y cuándo (planificación).** Todo se guarda en la base de datos (`user_settings` y
`vocabulary_items.inbox_decision`), así que es igual en cualquier dispositivo (`features/planning`):

- **Plan de hoy** (Inicio): eliges palabras sueltas (hasta 30), un conjunto (lo que más le falta) o
  «Sorpréndeme» (8, mitad nuevas). En Repasar aparece el modo **Mi plan de hoy**: un calentamiento con
  hasta 5 pendientes urgentes y luego todas las elegidas, estén o no pendientes. Caduca al cambiar de día.
- **Bandeja** (`/bandeja`): cada palabra nueva se desliza a la derecha (**Aprender ya**), a la
  izquierda (**Más tarde**: no entra al repaso hasta devolverla) o hacia arriba (**Ya la sé**: si la
  escribes bien pasa a «Casi aprendida» y se comprueba al día siguiente; si fallas, va a «Aprender
  ya»). Teclas ← ↑ → y Z para deshacer.
- **Enfoque de la semana**: desde un conjunto («Enfocar esta semana») o desde el plan; durante 7 días
  sus palabras nuevas van primero.
- **Orden y ritmo de las nuevas** (Repasar → «Palabras nuevas»): nuevas por día (5–30) y orden
  (mezcladas por conjunto —por defecto, para que un conjunto nuevo no quede detrás de los viejos—,
  más antiguas, más recientes o al azar), con el pronóstico de cuándo llegan las que esperan.
  Prioridad: plan → «Aprender ya» → enfoque → orden elegido.

**Historia con tus palabras (IA).** Eliges de 3 a 10 palabras, un género (misterio, terror,
telenovela…), nivel (A2–B2), protagonista opcional y «giro loco». `complete-vocabulary`
(`kind: "story"`) escribe 3–5 párrafos y 3 preguntas de comprensión. Cada uso de una palabra va
marcado `{{forma en el texto|palabra}}` (acepta conjugaciones: `{{delayed|delay}}`), también en la
traducción al español (`{{equipaje|luggage}}`), que debe quedar 100 % en español. Si una historia
antigua dejó la palabra en inglés dentro del español, la app muestra tu traducción en su lugar.

- **Lectura:** toca una palabra para ver su significado y oírla; «Ver en español» muestra el párrafo
  traducido con tus palabras resaltadas (y se ilumina la que tocaste).
- **Audio:** misma voz de ElevenLabs que las palabras (función `pronounce`). Una palabra usa su audio
  de siempre; «Escuchar» lee el párrafo en frases de hasta 200 caracteres (`{ storyId, paragraph,
part }`, solo historias del propio usuario) que suenan seguidas. Cada frase se genera una vez y se
  reutiliza; cuenta para los límites de `pronounce` (40 audios nuevos por usuario y día, 15 000
  caracteres al mes en total). Un párrafo cuesta unos 200–300 créditos de ElevenLabs la primera vez.
- **Reto:** devuelves cada palabra a su hueco (con pista en español), luego las preguntas. Cada
  palabra del reto se registra como práctica (a la primera = La sabía).
- Las historias se guardan en la tabla `stories` (se muestran las 12 últimas): releerlas, repetir el
  reto o volver a escuchar no gasta IA ni créditos.

**Juegos.** Los cuatro comparten `features/games/kit`: el mundo de cada uno (`GameWorld`, con sus colores
propios en claro y oscuro), el gato en escena (`GameHero` + `GameCat`), los efectos en un lienzo (`GameFx`
sobre `ParticleField`), la cuenta regresiva, el marcador y los sonidos sintetizados (`GameSounds`, sin
archivos; el silencio dura la visita). Las reglas y los puntos son funciones puras en `domain/`. Con
«reducir movimiento» no hay explosiones, sacudidas ni confeti.

**Nada se guarda en el navegador.** Tema, meta diaria, último conjunto, récords de juegos, plan,
enfoque e historias viven en la base de datos. Lo único que queda en el navegador es la sesión de
inicio de sesión de Supabase (sin ella habría que iniciar sesión en cada recarga). Al cargar, la app
borra las preferencias que versiones anteriores guardaban en `localStorage`.

Todas las rutas salvo `/login` y `/registro` exigen sesión: sin ella se redirige a `/login`
(recordando la ruta pedida en `returnUrl`, solo si es interna). Quien ya tiene sesión y abre
`/login` va directo a `/inicio`. `/match` redirige a `/estudiar/emparejar`.

## Autenticación y seguridad

- **Correo y contraseña** con Supabase Auth ([`auth.service.ts`](src/app/core/auth/auth.service.ts)).
  Sin recuperación de contraseña ni proveedores externos por ahora. La sesión persiste en el navegador
  y se sincroniza entre pestañas: si se cierra en una, la otra vuelve a `/login`.
- Los mensajes de error no revelan si falló el correo o la contraseña.
- Al cerrar sesión o cambiar de usuario se vacía el estado en memoria (no queda nada de la cuenta anterior).
- Todas las tablas tienen **RLS** y políticas solo para el rol `authenticated` con
  `owner_id = auth.uid()`. El rol `anon` no tiene permisos. No existen políticas públicas.
- Claves foráneas compuestas `(id, owner_id)` impiden asociar datos a recursos de otro usuario.
- Privilegios mínimos: el historial (`review_events`) es de solo inserción y lectura.
- Las funciones RPC son `security invoker` (respetan RLS) y no se pueden ejecutar como `anon`.
- En el frontend solo existe la clave **publicable**. Nunca usar `service_role` ni contraseñas de base de datos.
- Las pantallas de acceso no validan nada de seguridad en el cliente: la contraseña mínima de 8
  caracteres es una ayuda; la política real la define Supabase (Authentication → Policies).
- Las sesiones anónimas de versiones anteriores se descartan en el navegador; sus datos quedan
  huérfanos en la base y no se migran a ninguna cuenta.

## Modelo de datos

| Tabla                 | Contenido                                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `study_sets`          | Conjuntos (nombre único por usuario, descripción opcional).                                                                                                  |
| `vocabulary_items`    | Palabra en inglés, traducción, ejemplo, notas, pronunciación aproximada (`pronunciation_es`) y decisión de la Bandeja (`inbox_decision`: now/later).         |
| `review_events`       | Historial inmutable de intentos: grado (`again`/`hard`/`good`), tipo de pregunta, dirección, origen, modo, estado resultante e id de intento (idempotencia). |
| `review_states`       | Estado de aprendizaje por palabra: estado, dominio, dificultad, rachas, retención, estadísticas por dirección, intervalo y próximo repaso. Sin fila = nueva. |
| `user_settings`       | Una fila por usuario: tema, meta diaria, orden y ritmo de nuevas, último conjunto, enfoque semanal, plan de hoy y récords de juegos.                         |
| `stories`             | Historias generadas con IA: género, nivel, palabras y texto (JSON). Se pueden borrar.                                                                        |
| `pronunciation_audio` | Índice de audios generados (caché, bloqueo de duplicados y consumo). Solo la usa la Edge Function.                                                           |

Borrados en cascada: conjunto → palabras → historial y estado de aprendizaje. Las estadísticas no se
almacenan: se calculan con conteos en la base de datos (`get_learning_overview`, `get_weekly_progress`).

## Reglas de estudio

### Aprendizaje adaptativo

Cada respuesta —flashcards, cuestionarios y Repasar— actualiza la palabra. El algoritmo es una
función pura ([`learning-state.ts`](src/app/features/spaced-repetition/domain/learning-state.ts)) y
todos sus umbrales están en [`learning-config.ts`](src/app/features/spaced-repetition/domain/learning-config.ts)
(se pueden cambiar ahí o proveer otra configuración con `LEARNING_CONFIG`).

**Evaluación.** Flashcards y Repasar: **No la sabía** · **Me costó** · **La sabía** (teclas 1, 2, 3).
Girar la tarjeta no cuenta. Cuestionarios: un error es «No la sabía»; un acierto, «La sabía» (una
tilde de menos no es un fallo de memoria).

**Peso de cada acierto** = tipo de pregunta × grado: escrita 1 · flashcard 0,8 · selección
múltiple 0,5; «Me costó» vale la mitad.

**Tiempo entre intentos de la misma palabra:**

| Separación    | Interpretación                                                          |
| ------------- | ----------------------------------------------------------------------- |
| < 10 min      | Repetición inmediata: cuenta en el historial, no suma dominio ni racha. |
| 10 min – 12 h | Intento independiente: suma dominio y racha.                            |
| ≥ 12 h        | Comprobación de retención (vale el doble tras 7 días sin verla).        |

Un fallo repetido de inmediato no se castiga dos veces.

**Estados** (cada palabra está en uno solo):

| Estado                    | Criterio                                                                                                  |
| ------------------------- | --------------------------------------------------------------------------------------------------------- |
| Nueva                     | Sin intentos.                                                                                             |
| En aprendizaje            | Practicada, sin dominio suficiente.                                                                       |
| Difícil                   | ≥ 3 intentos, ≥ 2 fallos y dificultad ≥ 45. Deja de serlo con dificultad < 30 (histéresis).               |
| Dominada provisionalmente | Dominio ≥ 70, ≥ 3 puntos de aciertos seguidos y racha que abarca ≥ 2 h. Posible en un solo día.           |
| Aprendida                 | Lo anterior + ≥ 1,5 puntos de retención (2 comprobaciones en días distintos) y racha que abarca ≥ 3 días. |

- **Dominio actual** (0–100): cada acierto suma `0,35 × peso` de lo que falta hasta 100; un fallo lo reduce a la mitad.
- **Dificultad** (0–100): 50 % errores recientes (últimos 8), 20 % historial completo (suavizado),
  15 % olvidos de palabras ya dominadas, 15 % dirección que más cuesta; cada acierto seguido la reduce
  un 15 % (hasta 4). No depende solo del porcentaje histórico.
- Un fallo de una palabra dominada o aprendida es un **olvido**: vuelve a aprendizaje y su retención
  se comprueba de nuevo.

**Programación (SRS):** tras un fallo, 10 min. En aprendizaje: 1 h tras el primer acierto y 4 h
después («Me costó» retrocede un paso). Al dominarla: al día siguiente. Después, el intervalo se
multiplica por 2,5 («Me costó»: × 1,2) según el tiempo que realmente la recordó, hasta 120 días; las
aprendidas nunca salen de los repasos. Un repaso adelantado (antes de la mitad del intervalo)
mantiene la fecha. Los intervalos de días empiezan a medianoche local.

**Persistencia.** `record_learning_attempt` guarda el intento y el estado en una transacción:
idempotente por id de intento (un reenvío por corte de red no duplica) y con control de versión (si
otra pestaña escribió antes, el cliente relee y recalcula). En una sesión de flashcards, la tarjeta
que no sabías se repite una vez al final, pero solo se registra el primer intento.

**Historial previo.** Las 30 respuestas anteriores (binarias) se reprocesaron una vez con este
algoritmo: flashcards como autoevaluación y cuestionarios —cuyo tipo no se guardó— con el peso más
bajo. No se inventó ningún intento.

### Repasar

- **Repaso inteligente** (recomendado): pendientes por prioridad (difíciles, en aprendizaje, por
  verificar, aprendidas) intercaladas con las nuevas que te queden hoy (límite diario ajustable, 15
  por defecto) en el orden del planificador; máx. 40 tarjetas, con al menos un cuarto reservado a
  nuevas.
- **Mi plan de hoy** (si armaste uno): calentamiento de pendientes urgentes y tus palabras elegidas.
- **Mis dificultades**: difíciles y palabras con fallos, aunque no estén pendientes (máx. 20).
- **Aprendidas**: palabras con retención comprobada, las más próximas primero.
- `?mode=difficult` abre directamente un modo.

### Cuestionarios

- Tipos: selección múltiple, respuesta escrita o mixto. Direcciones: EN→ES, ES→EN o ambas.
- Los distractores son traducciones reales del mismo conjunto. Se descartan los equivalentes a
  la respuesta y los de palabras con la misma pregunta. Con pocas respuestas distintas hay menos
  opciones (mínimo 2) o la pregunta pasa a escrita, y se informa al usuario.
- Respuestas escritas: se ignoran mayúsculas, espacios extra y puntuación en los extremos.
  Las alternativas se separan con «/» o «;». Sin tildes se acepta **con aviso**; la **ñ ≠ n**.

### Progreso

- **Barra segmentada** con los cinco estados (gris nuevas, amarillo en aprendizaje, rojo difíciles,
  azul dominadas, verde aprendidas); la suma es el total. También en cada tarjeta de conjunto.
- **% aprendido** = aprendidas / total; **% dominio provisional** = dominadas / total (por separado).
- **Precisión:** aciertos (incluidos «Me costó») / respuestas. Mide respuestas, no palabras.
- **Racha:** días seguidos (hora local) con al menos una respuesta; la de ayer se conserva hasta medianoche.
- Además: palabras que necesitan atención (con su motivo), dominadas hoy, aprendidas recientemente,
  evolución de las últimas 8 semanas, próximos repasos e historial reciente.

## Pronunciación y audio

### Pronunciación escrita

- Campo opcional `pronunciation_es` (máx. 100 caracteres), escrito a mano o sugerido por la IA al
  pulsar «Completar con IA»; no usa IPA. La sílaba acentuada va en mayúsculas: `TRÁ-bol-shú-ting`.
- Se muestra bajo la palabra en el vocabulario y en la cara en inglés de las flashcards y de Repasar.

### Audio con ElevenLabs

Flujo: botón de altavoz → Edge Function [`pronounce`](supabase/functions/pronounce/) → si el audio
existe, devuelve una URL firmada (1 h); si no, lo genera **una sola vez** con ElevenLabs, lo guarda en
Storage y devuelve la URL. Las repeticiones reutilizan el archivo (en memoria del navegador y en Storage).

- **Clave de caché:** `sha256(texto + voz + modelo + formato + idioma)` → `pronunciations/v1/<voz>/<hash>.mp3`.
  Si se edita una palabra cambia el hash, así que nunca se reproduce el audio de la versión anterior.
  Los archivos no se borran: el mismo texto puede usarlo otra palabra o conjunto.
- **Concurrencia:** `claim_pronunciation_audio` reserva la generación en una transacción con bloqueo;
  una segunda petición simultánea espera (el cliente reintenta como máximo 2 veces) y reutiliza el resultado.
- **Seguridad:** la clave de ElevenLabs solo existe como secreto de Edge Functions (`ElevenLabs` o
  `ELEVENLABS_API_KEY`). La función exige un usuario autenticado no anónimo (`verify_jwt` + validación
  en el código, porque la plataforma deja pasar peticiones con solo la clave publicable), acepta únicamente
  el id de una palabra del propio usuario (RLS), nunca texto libre. Bucket `pronunciations` privado, sin
  políticas: solo la función escribe y firma URLs. La tabla `pronunciation_audio` no es accesible desde clientes.
- **Consumo:** 40 audios nuevos por usuario cada 24 h y 15.000 caracteres al mes en total (ambos
  configurables). Sin reintentos automáticos contra ElevenLabs. Nada se genera al abrir un conjunto.
- **Velocidades:** normal (1×) y lenta (0,75×) con `HTMLAudioElement.playbackRate` sobre el mismo archivo.
- **Flashcards y Repasar:** el audio va fuera del botón de la tarjeta (no la gira) y solo aparece con la
  cara en inglés visible: en ES→EN, tras girar. No modifica resultados ni el SRS.
- **Voz y modelo:** Matilda (`XrExE9yKIg1WjnnlVkGX`, inglés estadounidense) con `eleven_flash_v2_5`,
  MP3 de 32 kbps. Según ElevenLabs, las voces predefinidas podrían retirarse el 31/12/2026: los audios
  guardados siguen funcionando y basta con configurar otra voz para los nuevos.

Configuración opcional (Edge Functions → Secrets): `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID`,
`PRONOUNCE_DAILY_LIMIT`, `PRONOUNCE_MONTHLY_CHAR_LIMIT` y `PRONOUNCE_ALLOWED_ORIGINS` (orígenes CORS
separados por comas; por defecto `http://localhost:4200` y
`https://cards-eight-orcin.vercel.app`). Si se configura `PRONOUNCE_ALLOWED_ORIGINS`, su valor
reemplaza la lista predeterminada: incluye todos los orígenes necesarios, por ejemplo
`http://localhost:4200,https://cards-eight-orcin.vercel.app`.

Pruebas de la lógica de la función (sin red): `node --test supabase/functions/pronounce/logic.test.ts`.
Despliegue: `supabase functions deploy pronounce` (con `verify_jwt` activo).

## Autocompletado de vocabulario con IA

En el formulario de palabra, **Completar con IA** rellena traducción, pronunciación aproximada,
ejemplo y nota. No guarda nada: el usuario revisa, puede deshacer y decide.

Flujo: Angular → Edge Function [`complete-vocabulary`](supabase/functions/complete-vocabulary/) →
OpenRouter (`/api/v1/chat/completions`) → modelo.

- **Seguridad:** la clave solo existe como secreto `OPENROUTER_API_KEY`; no llega al navegador ni a
  los registros. Exige usuario autenticado no anónimo; el término se limita a 100 caracteres.
- **Contexto:** se envía la palabra y el nombre y descripción de su conjunto (leídos con RLS). Se
  prioriza el sentido técnico (redes, Fortinet, ciberseguridad) y se avisa si hay ambigüedad. Una
  palabra no reconocida devuelve un error en lugar de una definición inventada.
- **Validación:** JSON con esquema; la función revisa campos y longitudes. Una pronunciación con IPA o
  sin sílaba en mayúsculas se descarta y se conservan los demás campos.
- **Consumo:** una llamada por clic, sin reintentos, salida limitada a 500 tokens, razonamiento
  desactivado y 15 solicitudes por usuario y minuto (en memoria, por instancia). No se usa al estudiar.

### Modelo y configuración

Modelo por defecto: `anthropic/claude-haiku-5.5` (a nov. 2026, 0,10 USD por millón de tokens de entrada
y 0,50 USD de salida: del orden de 0,15 USD por cada 1.000 palabras; es una estimación). Para cambiarlo
sin tocar Angular, define el secreto `OPENROUTER_MODEL` con un modelo que admita salidas estructuradas
y permita desactivar el razonamiento (p. ej. `openai/gpt-6-luna` o `google/gemini-3.1-flash-lite`).

| Secreto              | Obligatorio | Uso                                                                           |
| -------------------- | ----------- | ----------------------------------------------------------------------------- |
| `OPENROUTER_API_KEY` | Sí          | Clave de OpenRouter. Conviene ponerle un límite de crédito.                   |
| `OPENROUTER_MODEL`   | No          | Identificador del modelo.                                                     |
| `AI_ALLOWED_ORIGINS` | No          | Orígenes CORS; si falta usa `PRONOUNCE_ALLOWED_ORIGINS` o los de por defecto. |

Despliegue (con una cuenta que tenga acceso al proyecto **Cards**; indica siempre la referencia para no
desplegar en otro proyecto enlazado):

```bash
supabase login
supabase functions deploy complete-vocabulary --project-ref bsdcswwsspidnhsfuxei
```

Pruebas de la función (sin red ni claves): `node --test supabase/functions/complete-vocabulary/*.test.ts`.

## Música con letra sincronizada

Ruta `/estudiar/musica` (`?cancion=<id de LRCLIB>` abre una canción). Buscas una canción, se
reproduce su video de YouTube y la letra avanza sola, palabra por palabra cuando la fuente lo permite.

- **Edge Function `song-sync`** (`search`, `load`, `videos`). La búsqueda solo consulta LRCLIB (gratis,
  sin cuota de YouTube). Al abrir una canción se elige la mejor letra disponible:
  1. LRCLIB `lyricsfile` con tiempos por palabra;
  2. LRCMux (Deezer, KuGou…) con tiempos por palabra;
  3. LRCLIB `syncedLyrics` (por línea: Angular reparte cada línea entre sus palabras según sus sílabas);
  4. LRCLIB `plainLyrics` (sin tiempos).
- **Video:** con el secreto opcional `YOUTUBE_API_KEY` se usa la YouTube Data API (solo videos
  insertables; ~100 búsquedas al día con la cuota gratuita); sin él, o si se agota la cuota, se lee la
  página de resultados de YouTube. Van primero los del canal del artista: las copias de
  terceros suelen estar bloqueadas fuera de YouTube (error 150), aunque oEmbed responda que se
  pueden insertar. Después cuenta que duren lo mismo que la letra y que sean audio.
- **Caché:** cada canción se prepara una sola vez y queda en `songs` (la escribe solo la función con la
  clave secreta; los usuarios la leen). El desfase de la letra, el video elegido y las escuchas de cada
  usuario van en `user_songs` (RLS: solo las suyas).
- **Sincronización en el navegador:** el reproductor de YouTube informa su posición a saltos; un reloj
  suavizado (`playback-clock.ts`) extrapola entre informes, así que el resaltado sigue al video al pausar,
  reanudar, adelantar o retroceder (también desde los controles de YouTube).
- **Ajustes:** desfase fino (±0,25 s), calibrar tocando la línea cuando empieza, aviso si el video dura
  distinto que la letra, cambiar de video o pegar un enlace. YouTube avisa del bloqueo al cargar
  el video, así que se pasa al siguiente sin avisar; si fallan todos se buscan otros una vez.

- **Tres modos de la letra:** _Escuchar_ (karaoke), _Guardar palabras_ (tocas una palabra, o varias de la
  misma línea para una expresión, y la guardas en un conjunto existente o en uno nuevo creado en el mismo
  diálogo, con la línea como ejemplo y autocompletado con IA; las que ya tienes se marcan) y _Completar_
  (solo con letra sincronizada).
- **Completa la letra** (`domain/cloze.ts`, `state/cloze-game.ts`): cuatro niveles (Principiante 10 %
  con la primera letra, Intermedio 25 %, Avanzado 50 %, Experto 100 %). Los huecos se reparten por toda la
  canción y salen primero las palabras de tu vocabulario. Si la línea del hueco termina sin completarlo,
  la canción espera. Pista = una letra más (−3 puntos), «No la sé» = 0. Estrellas con el 50/70/90 % de
  los puntos; con 1 estrella se abre el siguiente nivel. El mejor resultado por canción y nivel va en
  `song_cloze_scores` (RLS: solo los suyos). Al final puedes guardar las palabras que costaron.

Despliegue: aplicar las migraciones `20261219000100_songs.sql` y `20261219000200_song_cloze_scores.sql`, y
`supabase functions deploy song-sync --project-ref bsdcswwsspidnhsfuxei`.

Pruebas de la función (sin red): `node --test supabase/functions/song-sync/*.test.ts`.

## Diseño y accesibilidad

- Tokens en [`shared/styles/`](src/app/shared/styles/): paleta índigo + coral con contraste
  verificado (texto ≥ 4.5:1, bordes de campos ≥ 3:1), modo claro/oscuro persistente.
- Animaciones según las skills de Emil Kowalski: solo `transform`/`opacity`, curvas propias,
  menos de 300 ms en la interfaz, `prefers-reduced-motion` respetado y sin animar acciones de teclado.
- HTML semántico, foco visible, diálogos nativos `<dialog>`, regiones `aria-live` y atajos de teclado
  en flashcards (Espacio, ←, →) y cuestionarios (1–4).

## Pendientes para el despliegue en Vercel

- [ ] Usar Node 24 LTS en Vercel (Project Settings → Node.js Version).
- [x] Comando de build `npm run build` y salida `dist/english-learning/browser`, definidos en `vercel.json`.
- [x] Fallback SPA para rutas sin extensión; las peticiones a archivos `.js`, `.css`, fuentes e imágenes
      no se convierten en `index.html` cuando falta el recurso.
- [ ] Decidir si la URL/clave publicable se inyectan por variables de entorno en tiempo de build
      (hoy están en `environment.ts`; son públicas por diseño).
- [ ] Activar CAPTCHA (Turnstile/hCaptcha) para el registro y el inicio de sesión, y revisar los límites de Auth.
- [ ] Configurar un SMTP propio si se mantiene _Confirm email_ (el integrado tiene un límite muy bajo).
- [ ] Definir la URL del sitio y las URLs de redirección en Authentication → URL Configuration.
- [ ] Decidir si se añade recuperación de contraseña (hoy no existe).
- [ ] Añadir el dominio de producción a `PRONOUNCE_ALLOWED_ORIGINS` (secreto de Edge Functions).
- [ ] Revisar `get_advisors` de Supabase (seguridad y rendimiento) antes de publicar.
- [ ] Verificar navegación directa y recarga en `/sets/:id`, `/review` y `/progress`.
- [ ] Probar en dispositivos reales (iOS Safari y Android Chrome): giro de tarjetas, teclado virtual, áreas seguras.

### Si aparece «Failed to load module script» con MIME `text/html`

Significa que una URL de JavaScript respondió con HTML. La configuración anterior devolvía
`index.html` incluso para archivos inexistentes y permitía conservar las respuestas `.js` un año.
La configuración actual limita el fallback a rutas sin extensión y exige revalidar HTML, JavaScript
y CSS. Consulta las reglas de [rewrites de Vercel](https://vercel.com/docs/project-configuration/vercel-json#rewrites).

Después de publicar este cambio, haz una recarga completa (`Ctrl + Shift + R`). Si persiste,
abre DevTools → Network, activa **Disable cache** y recarga. No es necesario borrar la sesión
ni el almacenamiento de Supabase. Un módulo válido debe responder `200` con un tipo MIME
JavaScript; un archivo inexistente debe responder `404`, sin devolver el HTML de la aplicación.
