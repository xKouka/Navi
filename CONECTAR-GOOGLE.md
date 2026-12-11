# Entrar con Google (Supabase)

Mientras no se conecte Supabase, Navi Caja usa usuarios con PIN guardados en cada navegador.
Cuando sigas estos pasos, la app pasa sola a **entrar con Google**, y los usuarios, roles y datos
quedan en la base de Supabase, protegidos en el servidor.

Las cuentas las creas tú. Ningún paso de esta guía necesita compartir contraseñas.

## 1. Crear el proyecto de Supabase

1. Entra a <https://supabase.com> y crea una cuenta (gratis).
2. **New project**: ponle de nombre `navi-caja` y elige una región cercana (por ejemplo, East US).
3. Cuando termine de crearse, abre **Project Settings > API Keys** (o el botón **Connect**) y copia:
   - **Project URL**: la dirección que termina en `.supabase.co`.
   - **Publishable key**, que empieza por `sb_publishable_`. En proyectos más viejos se llama **anon public key**.
     Es pública: está pensada para ir dentro de la app.
   - No copies la **secret key** ni la **service_role key**: esas no se comparten nunca.

## 2. Crear las tablas

1. En Supabase, abre **SQL Editor > New query**.
2. Pega todo el contenido de `supabase/instalar.sql` y pulsa **Run**. Crea las tablas, los roles con sus reglas
   y carga los datos de la hoja de Google.
3. Debe terminar con «Success. No rows returned». Ejecútalo una sola vez.

## 3. Crear la credencial de Google

1. Entra a <https://console.cloud.google.com> con la cuenta de Google de Navi.
2. Crea un proyecto, por ejemplo `navi-caja`.
3. Abre **APIs y servicios > Pantalla de consentimiento de OAuth**. Elige **Externo**, ponle nombre «Navi Caja» y añade tu correo.
4. Abre **APIs y servicios > Credenciales > Crear credenciales > ID de cliente de OAuth**:
   - Tipo: **Aplicación web**.
   - **URI de redireccionamiento autorizados**: pega la que muestra Supabase en
     **Authentication > Sign In / Providers > Google**. Tiene la forma
     `https://TU-PROYECTO.supabase.co/auth/v1/callback`.
5. Copia el **ID de cliente** y el **Secreto del cliente**.

## 4. Activar Google en Supabase

1. En Supabase, abre **Authentication > Sign In / Providers > Google**.
2. Actívalo y pega el ID de cliente y el secreto.
3. En **Authentication > URL Configuration**, añade a **Redirect URLs**:
   - `http://localhost:3100`
   - la dirección donde publiques la app, cuando la tengas.

## 5. Conectar la app

Crea el archivo `apps/web/.env.local` con:

```
NEXT_PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=la-publishable-key
```

Después reinicia la app.

## Qué pasa después

- **La primera persona que entre** con Google queda como **administradora**.
- **Para que otra persona pueda entrar**: el administrador la añade en **Ajustes > Usuarios y permisos**
  con su correo de Google y le elige un rol.
- **Quien entre con un correo que no está en la lista** ve «Todavía no tienes acceso».
- **Los permisos también se cumplen en el servidor** (reglas RLS). Por ejemplo, un «Vendedor» no puede
  borrar gastos ni cambiar el stock, aunque intente saltarse la pantalla.
- **Los usuarios con PIN no se pasan solos a Supabase:** los usuarios con PIN que crees antes de este cambio
  quedan solo en ese navegador. Hay que volver a añadirlos con su correo.
