# Ventana del hito: un hito, un camino, un lugar

Fecha: 2026-11-27 · Rama: `feature/ventana-hito` · Maqueta aprobada por Edson:
https://claude.ai/artifact/KaWkx967ypZrDG1Dh9arv5

## Glosario (las pantallas usan estas palabras)

- **Hito:** una meta del contrato que se da por cumplida con un documento final
  (perfeccionamiento → contrato firmado; ampliación de plazo → resolución; valorización → conformidad).
  Por cuándo aparece puede ser de catálogo, periódico, eventual, opcional o propio; eso no cambia
  que tenga su trámite.
- **Documentos:** lo que el contratista reúne antes de presentar (requisitos del hito).
- **Trámite:** el camino que recorre el expediente desde que se presenta hasta que vuelve la respuesta.
  Un hito tiene un trámite; puede ir y volver por observaciones.
- **Paso:** cada parada del camino: quién lo tiene (contratista, supervisor, entidad y su oficina),
  plazo según la norma y la prueba que deja (N.º de registro, foto, informe, resolución).
- **Documento final:** la respuesta que cierra el camino. Al subirlo, el hito queda **Completado**.

## Lo que cambia en la ventana del hito

1. Arriba, el estado dice **quién lo tiene** («Con el supervisor», «En la entidad · Asesoría legal»,
   «Observado: te toca subsanar», «Te toca: …», «Reuniendo documentos», «Completado») y cuándo vence.
2. Tarjeta **«Lo tiene ahora»**: desde cuándo, plazo y el siguiente paso. En un hito sin pasos muestra
   la fecha límite, el plazo legal y la norma (reemplaza a «Norma y plazos»).
3. **«Camino del trámite»** (contraíble, reemplaza a la tabla de pasos): reunir documentos → los pasos
   con sus registros, observaciones y citaciones → subir el documento final. Contraído deja una barra de
   avance y el paso actual.
4. **«Registrar lo que pasó»** abre la hoja **«¿Qué pasó?»**: lo presentamos, respondieron, nos observaron,
   subsanamos, nos citaron, llegó la respuesta final. Cada opción usa el registro mínimo
   (N.º o foto, fecha de hoy).

## Decisiones

- El estado guardado del hito no cambia (Pendiente, En revisión, Observado, Completado); «quién lo tiene»
  es solo cómo se muestra.
- **Documento final:** se sube como documento del hito (tipo = «documento que completa el hito», o
  «Documento final» si no hay uno definido). Si el hito tiene pasos, además se registra como movimiento
  del último paso, y el motor del flujo lo da por Completado; los pasos sin registro quedan «sin respuesta».
  Sin pasos, el hito pasa a Completado como hasta ahora al subir ese documento.
- **Citación:** movimiento nuevo de tipo `citado` con `fechaCita` y `horaCita`. No cumple el paso; la fecha
  de la cita pasa a ser el vencimiento del paso. No exige N.º ni foto (una cita puede llegar por teléfono).
- En la nube cada movimiento se guarda como JSON: el tipo nuevo no necesita cambios en Supabase.
- Se mantienen al final de la ventana, sin cambios: «Documentos requeridos», «Otros documentos»,
  «Trámites internos» (solo si hay antiguos) y «Catálogo de este hito» (solo con permiso de catálogo).

## Qué hitos tienen camino (decisiones de Edson, 2026-11-27)

- **Con camino** (se derivan al supervisor o a la entidad y vuelve una respuesta): perfeccionamiento,
  programa de ejecución, valorizaciones, informes mensuales, recepción, liquidación, entregables de
  consultoría y los eventuales (ampliación, adicional, cambio de personal, consultas, mayores metrados,
  suspensión, intensificación). Plazos de la supervisión y la entidad «por verificar».
- **Recepción en un solo hito**: «Recepción de obra» (1.5.1) y «Recepción del servicio» (2.6.1)
  reemplazan a la solicitud, el informe y el acta; su documento final es el acta de recepción.
- **Entregables de consultoría** (2.3.1.1–2.3.1.3 y 2.4.1): se cumplen con la «Conformidad del
  entregable» (2026-11-28); el último paso es «La entidad revisa y da la conformidad».
- **Constancia de prestación** (2026-11-28): hito nuevo después de la liquidación y antes del archivo,
  en obra (1.5.7.1) y consultoría (2.6.4.1). Camino: solicitar la constancia a la entidad (contratista)
  → la entidad emite la constancia (plazo por verificar). Documento final: «Constancia de prestación».
  El código cuelga del de la liquidación porque los códigos de la semilla son fijos y los hitos de un
  contrato se ordenan por código.
- **Sin camino**: los hitos que no se derivan a nadie (garantías, SCTR, seguros, planes de seguridad y
  de residuos, control de obra, as-built, archivo…). Se cumplen subiendo su documento: el camino muestra
  solo «Reunir los documentos» → «Subir el documento final».

## Fuera de esta etapa

- Confirmar contra el Reglamento los plazos que quedan «por verificar».
- Confirmar el plazo de la entidad para emitir la constancia de prestación. (Ya definidos, 2026-11-28:
  la liquidación cierra con la «Resolución de liquidación» y los entregables con la conformidad.)
- Usar «quién lo tiene» también en la pestaña Trámites, el Expediente y el Panel.
