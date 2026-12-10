-- Profiles
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own profile read" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY "Own profile insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE POLICY "Own profile update" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(COALESCE(NEW.email, ''), '@', 1)))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Weddings
CREATE TABLE public.weddings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) BETWEEN 3 AND 50),
  partner_one text NOT NULL,
  partner_two text NOT NULL,
  wedding_date date,
  location text NOT NULL DEFAULT '',
  theme text NOT NULL DEFAULT 'garden',
  accent text NOT NULL DEFAULT 'default',
  font_pair text NOT NULL DEFAULT 'default',
  hero_image_url text,
  privacy text NOT NULL DEFAULT 'public' CHECK (privacy IN ('public', 'password', 'hidden')),
  guest_password_hash text,
  published boolean NOT NULL DEFAULT false,
  rsvp_deadline date,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.wedding_members (
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (wedding_id, user_id)
);
CREATE INDEX wedding_members_user_idx ON public.wedding_members (user_id);

CREATE OR REPLACE FUNCTION public.is_wedding_member(_wedding_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.wedding_members WHERE wedding_id = _wedding_id AND user_id = auth.uid())
$$;
REVOKE EXECUTE ON FUNCTION public.is_wedding_member(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_wedding_member(uuid) TO authenticated, service_role;

GRANT SELECT, UPDATE ON public.weddings TO authenticated;
GRANT ALL ON public.weddings TO service_role;
ALTER TABLE public.weddings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read wedding" ON public.weddings FOR SELECT TO authenticated USING (public.is_wedding_member(id));
CREATE POLICY "Members update wedding" ON public.weddings FOR UPDATE TO authenticated USING (public.is_wedding_member(id)) WITH CHECK (public.is_wedding_member(id));

GRANT SELECT ON public.wedding_members TO authenticated;
GRANT ALL ON public.wedding_members TO service_role;
ALTER TABLE public.wedding_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read members" ON public.wedding_members FOR SELECT TO authenticated USING (public.is_wedding_member(wedding_id));

CREATE TABLE public.wedding_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  email text NOT NULL,
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wedding_invites_wedding_idx ON public.wedding_invites (wedding_id);

CREATE TABLE public.site_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('home', 'story', 'schedule', 'travel', 'party', 'photos', 'faq', 'rsvp')),
  title text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  visible boolean NOT NULL DEFAULT true,
  content jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (wedding_id, type)
);

CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  name text NOT NULL,
  starts_at timestamptz,
  venue text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  meal_options text[] NOT NULL DEFAULT '{}',
  invite_all boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX events_wedding_idx ON public.events (wedding_id);

CREATE TABLE public.households (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  name text NOT NULL,
  rsvp_token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  link_opened_at timestamptz,
  responded_at timestamptz,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX households_wedding_idx ON public.households (wedding_id);

CREATE TABLE public.guests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  first_name text NOT NULL DEFAULT '',
  last_name text NOT NULL DEFAULT '',
  email text,
  tags text[] NOT NULL DEFAULT '{}',
  is_child boolean NOT NULL DEFAULT false,
  is_plus_one boolean NOT NULL DEFAULT false,
  dietary text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX guests_wedding_idx ON public.guests (wedding_id);
CREATE INDEX guests_household_idx ON public.guests (household_id);

CREATE TABLE public.event_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  guest_id uuid NOT NULL REFERENCES public.guests(id) ON DELETE CASCADE,
  UNIQUE (event_id, guest_id)
);
CREATE INDEX event_invites_wedding_idx ON public.event_invites (wedding_id);
CREATE INDEX event_invites_guest_idx ON public.event_invites (guest_id);

CREATE TABLE public.rsvp_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  guest_id uuid NOT NULL REFERENCES public.guests(id) ON DELETE CASCADE,
  response text NOT NULL CHECK (response IN ('attending', 'declined')),
  meal_choice text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, guest_id)
);
CREATE INDEX rsvp_responses_wedding_idx ON public.rsvp_responses (wedding_id);
CREATE INDEX rsvp_responses_guest_idx ON public.rsvp_responses (guest_id);

CREATE TABLE public.rsvp_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  prompt text NOT NULL,
  position integer NOT NULL DEFAULT 0
);
CREATE INDEX rsvp_questions_wedding_idx ON public.rsvp_questions (wedding_id);

CREATE TABLE public.rsvp_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.rsvp_questions(id) ON DELETE CASCADE,
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  answer text NOT NULL DEFAULT '',
  UNIQUE (question_id, household_id)
);
CREATE INDEX rsvp_answers_wedding_idx ON public.rsvp_answers (wedding_id);
CREATE INDEX rsvp_answers_household_idx ON public.rsvp_answers (household_id);

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('save_the_date', 'invitation', 'update')),
  subject text NOT NULL,
  body text NOT NULL DEFAULT '',
  audience text NOT NULL DEFAULT 'all',
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_wedding_idx ON public.messages (wedding_id);

CREATE TABLE public.message_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  email text,
  status text NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'sent', 'failed', 'no_email')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX message_recipients_wedding_idx ON public.message_recipients (wedding_id);
CREATE INDEX message_recipients_message_idx ON public.message_recipients (message_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['wedding_invites','site_pages','events','households','guests','event_invites','rsvp_responses','rsvp_questions','rsvp_answers','messages','message_recipients']
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "Members manage %s" ON public.%I FOR ALL TO authenticated USING (public.is_wedding_member(wedding_id)) WITH CHECK (public.is_wedding_member(wedding_id))', t, t);
  END LOOP;
END $$;

-- Create a wedding with its starter site
CREATE OR REPLACE FUNCTION public.create_wedding(_slug text, _partner_one text, _partner_two text, _wedding_date date, _location text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid; _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF btrim(_partner_one) = '' OR btrim(_partner_two) = '' THEN RAISE EXCEPTION 'Both names are required'; END IF;
  IF EXISTS (SELECT 1 FROM public.weddings WHERE slug = _slug) THEN RAISE EXCEPTION 'slug_taken'; END IF;
  INSERT INTO public.weddings (slug, partner_one, partner_two, wedding_date, location, created_by)
  VALUES (_slug, btrim(_partner_one), btrim(_partner_two), _wedding_date, COALESCE(btrim(_location), ''), _uid)
  RETURNING id INTO _id;
  INSERT INTO public.wedding_members (wedding_id, user_id) VALUES (_id, _uid);
  INSERT INTO public.site_pages (wedding_id, type, title, position, content) VALUES
    (_id, 'home', 'Home', 0, jsonb_build_object('welcome', 'We can''t wait to celebrate with you. Here you''ll find everything you need for the big day.')),
    (_id, 'story', 'Our Story', 1, jsonb_build_object('body', 'Tell your guests how you met, the proposal, and what you love about each other.')),
    (_id, 'schedule', 'Schedule', 2, jsonb_build_object('note', '')),
    (_id, 'travel', 'Travel & Stay', 3, jsonb_build_object('body', 'Share how to get here and where to stay.', 'hotels', '[]'::jsonb)),
    (_id, 'party', 'Wedding Party', 4, jsonb_build_object('members', '[]'::jsonb)),
    (_id, 'photos', 'Photos', 5, jsonb_build_object('photos', '[]'::jsonb)),
    (_id, 'faq', 'FAQ', 6, jsonb_build_object('items', jsonb_build_array(
      jsonb_build_object('q', 'What should I wear?', 'a', 'Formal attire. Dress to dance!'),
      jsonb_build_object('q', 'Can I bring a guest?', 'a', 'Please check your invitation for the names we''ve included.')))),
    (_id, 'rsvp', 'RSVP', 7, jsonb_build_object('intro', 'Please let us know if you can make it.'));
  INSERT INTO public.events (wedding_id, name, starts_at, venue, position)
  VALUES (_id, 'Ceremony & Reception', CASE WHEN _wedding_date IS NULL THEN NULL ELSE (_wedding_date + time '16:00') AT TIME ZONE 'UTC' END, COALESCE(btrim(_location), ''), 0);
  RETURN _id;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_wedding(text, text, text, date, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_wedding(text, text, text, date, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.slug_available(_slug text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.weddings WHERE slug = _slug)
$$;
REVOKE EXECUTE ON FUNCTION public.slug_available(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.slug_available(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.accept_wedding_invite(_token uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _wid uuid; _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT wedding_id INTO _wid FROM public.wedding_invites WHERE token = _token AND accepted_at IS NULL;
  IF _wid IS NULL THEN RAISE EXCEPTION 'invite_invalid'; END IF;
  INSERT INTO public.wedding_members (wedding_id, user_id) VALUES (_wid, _uid) ON CONFLICT DO NOTHING;
  UPDATE public.wedding_invites SET accepted_at = now() WHERE token = _token;
  RETURN _wid;
END $$;
REVOKE EXECUTE ON FUNCTION public.accept_wedding_invite(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.accept_wedding_invite(uuid) TO authenticated;

-- Photo uploads: members write only inside their wedding's folder
CREATE POLICY "Members upload wedding photos" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'wedding-photos' AND (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' AND public.is_wedding_member(((storage.foldername(name))[1])::uuid));
CREATE POLICY "Members update wedding photos" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'wedding-photos' AND (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' AND public.is_wedding_member(((storage.foldername(name))[1])::uuid));
CREATE POLICY "Members delete wedding photos" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'wedding-photos' AND (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' AND public.is_wedding_member(((storage.foldername(name))[1])::uuid));
