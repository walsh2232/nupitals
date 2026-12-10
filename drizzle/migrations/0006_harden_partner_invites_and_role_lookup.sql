-- Consume a partner invitation exactly once and only for its verified recipient.
CREATE OR REPLACE FUNCTION public.accept_wedding_invite(_token uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _wid uuid; _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  UPDATE public.wedding_invites AS invite
  SET accepted_at = now()
  WHERE invite.token = _token AND invite.accepted_at IS NULL
    AND EXISTS (
      SELECT 1 FROM auth.users AS recipient
      WHERE recipient.id = _uid AND recipient.email_confirmed_at IS NOT NULL
        AND lower(btrim(recipient.email)) = lower(btrim(invite.email))
    )
  RETURNING invite.wedding_id INTO _wid;
  IF _wid IS NULL THEN RAISE EXCEPTION 'invite_invalid'; END IF;
  INSERT INTO public.wedding_members (wedding_id, user_id) VALUES (_wid, _uid) ON CONFLICT DO NOTHING;
  RETURN _wid;
END $$;
REVOKE EXECUTE ON FUNCTION public.accept_wedding_invite(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.accept_wedding_invite(uuid) TO authenticated;

-- Users can check their own role; trusted server callers retain full checks.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (auth.uid() = _user_id OR coalesce(auth.jwt()->>'role', '') = 'service_role')
    AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
