-- Protect the platform owner from revocation through delegated admin tools.
CREATE SCHEMA IF NOT EXISTS nupitals_private;
REVOKE ALL ON SCHEMA nupitals_private FROM PUBLIC, anon, authenticated;
CREATE TABLE nupitals_private.platform_owners (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT
);
REVOKE ALL ON nupitals_private.platform_owners FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE nupitals_private.platform_owners ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION nupitals_private.protect_owner_role() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.role = 'admin' AND EXISTS (
    SELECT 1 FROM nupitals_private.platform_owners WHERE user_id = OLD.user_id
  ) THEN
    RAISE EXCEPTION 'platform_owner_protected';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION nupitals_private.protect_owner_role() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER protect_platform_owner BEFORE UPDATE OR DELETE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION nupitals_private.protect_owner_role();
