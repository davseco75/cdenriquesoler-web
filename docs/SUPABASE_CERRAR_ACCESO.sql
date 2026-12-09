-- ============================================================================
--  CERRAR EL ACCESO A LAS INSCRIPCIONES (documentos de menores)
--  Preparado el 09/12/2026. NO se ha ejecutado: lo ejecuta David en Supabase.
--
--  Problema: las políticas actuales dan acceso TOTAL a cualquier usuario
--  "authenticated". Si el proyecto permite registrarse libremente (opción por
--  defecto de Supabase), cualquiera puede crearse una cuenta con la clave pública
--  de la web y leer DNI, fotos y datos de los niños.
--
--  PASO 1 (lo más urgente, 30 segundos, sin SQL):
--    Supabase → Authentication → Sign In / Providers → desactivar
--    "Allow new users to sign up". Así nadie nuevo puede crearse una cuenta.
--
--  PASO 2: ejecutar este script en Supabase → SQL Editor. Solo podrán leer y
--  gestionar inscripciones los correos que pongas en la tabla staff.
-- ============================================================================

-- Quién es personal del club (cambia los correos por los reales)
CREATE TABLE IF NOT EXISTS public.staff (email TEXT PRIMARY KEY);
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
INSERT INTO public.staff (email) VALUES
  ('enriquesolergerencia@gmail.com')        -- PENDIENTE: añade aquí a quien deba ver inscripciones
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.es_staff() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.staff WHERE lower(email) = lower(auth.jwt() ->> 'email'));
$$;

-- Quitar el acceso a cualquier autenticado…
DROP POLICY IF EXISTS "auth_all_players"   ON public.players;
DROP POLICY IF EXISTS "auth_all_guardians" ON public.guardians;
DROP POLICY IF EXISTS "auth_all_documents" ON public.documents;
DROP POLICY IF EXISTS "auth_all_consents"  ON public.consents;
DROP POLICY IF EXISTS "auth_all_notes"     ON public.admin_notes;

-- …y darlo solo al personal del club
CREATE POLICY "staff_all_players"   ON public.players     FOR ALL TO authenticated USING (public.es_staff()) WITH CHECK (public.es_staff());
CREATE POLICY "staff_all_guardians" ON public.guardians   FOR ALL TO authenticated USING (public.es_staff()) WITH CHECK (public.es_staff());
CREATE POLICY "staff_all_documents" ON public.documents   FOR ALL TO authenticated USING (public.es_staff()) WITH CHECK (public.es_staff());
CREATE POLICY "staff_all_consents"  ON public.consents    FOR ALL TO authenticated USING (public.es_staff()) WITH CHECK (public.es_staff());
CREATE POLICY "staff_all_notes"     ON public.admin_notes FOR ALL TO authenticated USING (public.es_staff()) WITH CHECK (public.es_staff());

-- Archivos (bucket privado 'inscriptions')
DROP POLICY IF EXISTS "auth_read_docs"   ON storage.objects;
DROP POLICY IF EXISTS "auth_delete_docs" ON storage.objects;
CREATE POLICY "staff_read_docs"   ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'inscriptions' AND public.es_staff());
CREATE POLICY "staff_delete_docs" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'inscriptions' AND public.es_staff());

-- Comprobación: debe devolver solo políticas staff_* y anon_insert_*
SELECT schemaname, tablename, policyname, roles FROM pg_policies
WHERE tablename IN ('players','guardians','documents','consents','admin_notes','objects')
ORDER BY tablename, policyname;
