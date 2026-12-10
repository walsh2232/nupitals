CREATE TABLE public.wedding_plans (
  wedding_id uuid PRIMARY KEY REFERENCES public.weddings(id) ON DELETE CASCADE,
  plan text NOT NULL DEFAULT 'premium' CHECK (plan IN ('premium')),
  source text NOT NULL DEFAULT 'purchase' CHECK (source IN ('purchase','gift')),
  provider_ref text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.wedding_plans TO authenticated;
GRANT ALL ON public.wedding_plans TO service_role;
ALTER TABLE public.wedding_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read plan" ON public.wedding_plans FOR SELECT TO authenticated USING (public.is_wedding_member(wedding_id));

CREATE OR REPLACE FUNCTION public.is_premium(_wedding_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.wedding_plans WHERE wedding_id = _wedding_id)
$$;
REVOKE EXECUTE ON FUNCTION public.is_premium(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_premium(uuid) TO authenticated, service_role;

CREATE TABLE public.seating_tables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (btrim(name) <> ''),
  capacity integer NOT NULL DEFAULT 8 CHECK (capacity BETWEEN 1 AND 50),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX seating_tables_wedding_idx ON public.seating_tables (wedding_id);

CREATE TABLE public.seat_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  table_id uuid NOT NULL REFERENCES public.seating_tables(id) ON DELETE CASCADE,
  guest_id uuid NOT NULL UNIQUE REFERENCES public.guests(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX seat_assignments_wedding_idx ON public.seat_assignments (wedding_id);
CREATE INDEX seat_assignments_table_idx ON public.seat_assignments (table_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.seating_tables, public.seat_assignments TO authenticated;
GRANT ALL ON public.seating_tables, public.seat_assignments TO service_role;
ALTER TABLE public.seating_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seat_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members read seating tables" ON public.seating_tables FOR SELECT TO authenticated USING (public.is_wedding_member(wedding_id));
CREATE POLICY "Members remove seating tables" ON public.seating_tables FOR DELETE TO authenticated USING (public.is_wedding_member(wedding_id));
CREATE POLICY "Premium members add seating tables" ON public.seating_tables FOR INSERT TO authenticated WITH CHECK (public.is_wedding_member(wedding_id) AND public.is_premium(wedding_id));
CREATE POLICY "Premium members edit seating tables" ON public.seating_tables FOR UPDATE TO authenticated USING (public.is_wedding_member(wedding_id) AND public.is_premium(wedding_id)) WITH CHECK (public.is_wedding_member(wedding_id) AND public.is_premium(wedding_id));

CREATE POLICY "Members read seats" ON public.seat_assignments FOR SELECT TO authenticated USING (public.is_wedding_member(wedding_id));
CREATE POLICY "Members remove seats" ON public.seat_assignments FOR DELETE TO authenticated USING (public.is_wedding_member(wedding_id));
CREATE POLICY "Premium members add seats" ON public.seat_assignments FOR INSERT TO authenticated WITH CHECK (public.is_wedding_member(wedding_id) AND public.is_premium(wedding_id));
CREATE POLICY "Premium members edit seats" ON public.seat_assignments FOR UPDATE TO authenticated USING (public.is_wedding_member(wedding_id) AND public.is_premium(wedding_id)) WITH CHECK (public.is_wedding_member(wedding_id) AND public.is_premium(wedding_id));

CREATE OR REPLACE FUNCTION public.check_wedding_child()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'guests' THEN
    IF NOT EXISTS (SELECT 1 FROM public.households WHERE id = NEW.household_id AND wedding_id = NEW.wedding_id) THEN RAISE EXCEPTION 'Household belongs to another wedding'; END IF;
  ELSIF TG_TABLE_NAME IN ('event_invites','rsvp_responses') THEN
    IF NOT EXISTS (SELECT 1 FROM public.events WHERE id = NEW.event_id AND wedding_id = NEW.wedding_id) THEN RAISE EXCEPTION 'Event belongs to another wedding'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.guests WHERE id = NEW.guest_id AND wedding_id = NEW.wedding_id) THEN RAISE EXCEPTION 'Guest belongs to another wedding'; END IF;
  ELSIF TG_TABLE_NAME = 'rsvp_answers' THEN
    IF NOT EXISTS (SELECT 1 FROM public.rsvp_questions WHERE id = NEW.question_id AND wedding_id = NEW.wedding_id) THEN RAISE EXCEPTION 'Question belongs to another wedding'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.households WHERE id = NEW.household_id AND wedding_id = NEW.wedding_id) THEN RAISE EXCEPTION 'Household belongs to another wedding'; END IF;
  ELSIF TG_TABLE_NAME = 'message_recipients' THEN
    IF NOT EXISTS (SELECT 1 FROM public.messages WHERE id = NEW.message_id AND wedding_id = NEW.wedding_id) THEN RAISE EXCEPTION 'Message belongs to another wedding'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.households WHERE id = NEW.household_id AND wedding_id = NEW.wedding_id) THEN RAISE EXCEPTION 'Household belongs to another wedding'; END IF;
  ELSIF TG_TABLE_NAME = 'seat_assignments' THEN
    IF NOT EXISTS (SELECT 1 FROM public.seating_tables WHERE id = NEW.table_id AND wedding_id = NEW.wedding_id) THEN RAISE EXCEPTION 'Table belongs to another wedding'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.guests WHERE id = NEW.guest_id AND wedding_id = NEW.wedding_id) THEN RAISE EXCEPTION 'Guest belongs to another wedding'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_child BEFORE INSERT OR UPDATE ON public.seat_assignments FOR EACH ROW EXECUTE FUNCTION public.check_wedding_child();