# Mesa Lista

Aplicación web responsive para pedidos en mesa. El QR de cada mesa abre el menú, el cliente envía su pedido desde el teléfono y puede revisar el estado y el saldo. El administrador de caja gestiona platos y precios, crea QR por mesa y controla las cuentas.

## Iniciar en modo demostración

Sin variables de Supabase, la aplicación abre en modo demostración. Los platos, las mesas y los pedidos de muestra se guardan en el navegador. El cliente escanea el QR de su mesa, pide sin registrarse y consulta la cuenta de sus pedidos desde ese mismo navegador. El administrador entra en `/admin` con usuario **admin** y contraseña **admin1234**. Los datos de demostración no se sincronizan entre dispositivos.

```bash
npm install
npm run dev
```

## Conectar Supabase

1. Crea un proyecto en Supabase.
2. En el SQL Editor del proyecto, ejecuta [`supabase/schema.sql`](./supabase/schema.sql). Si ya lo ejecutaste antes, vuelve a ejecutar el archivo actualizado para crear el depósito `dish-images` y sus permisos de Storage.
3. Crea en **Authentication → Users** el usuario con correo indicado por `VITE_ADMIN_EMAIL` y contraseña `admin1234`. Luego habilítalo en `staff_members` con este SQL:

   ```sql
   insert into public.staff_members (user_id)
   select id from auth.users where email = 'admin@restaurante.com';
   ```

   La pantalla de caja recibe el nombre `admin` y valida esa contraseña con Supabase. El correo es la identidad interna de Supabase. Solo el administrador agregado a `staff_members` puede usar el panel. El cliente no necesita usuario ni contraseña.
4. Copia `.env.example` como `.env.local` y agrega la URL del proyecto y su clave pública (publishable o anon). Nunca pongas una clave `service_role` en el navegador.
5. Reinicia `npm run dev`.

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-clave-publica
VITE_ADMIN_EMAIL=admin@restaurante.com
```

Al desplegar, configura el dominio final como URL del sitio en Authentication. Los QR usan el origen donde se ejecuta la aplicación, así que los códigos impresos en desarrollo apuntan a `localhost` y deben generarse de nuevo desde el dominio publicado.

## Funciones incluidas

- Menú por categorías, búsqueda, carrito y notas para cocina.
- Pedidos ligados a la mesa y consulta privada de la cuenta desde el mismo navegador.
- Panel de administración protegido por Supabase Auth.
- Gestión de platos, precios, descripción, categoría, foto subida desde el dispositivo y disponibilidad.
- Almacenamiento público de fotos en Supabase Storage; solo el administrador habilitado puede cargarlas, reemplazarlas o eliminarlas.
- Alta de mesas, QR individual, vista para impresión y pausa de mesas.
- Vista de cuentas con detalle de pedidos, actualización de estado y cierre de pago.
- Modo claro y oscuro con preferencia guardada en el navegador.
- Las políticas RLS limitan las consultas públicas del navegador; el envío de pedidos valida mesa, disponibilidad y precio actual dentro de una función SQL.
