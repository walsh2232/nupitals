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
  END IF;
  RETURN NEW;
END $$;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['guests','event_invites','rsvp_responses','rsvp_answers','message_recipients'] LOOP
    EXECUTE format('CREATE TRIGGER check_child BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.check_wedding_child()',t);
  END LOOP;
END $$;
ALTER TABLE public.weddings ADD CONSTRAINT wedding_names_nonempty CHECK (btrim(partner_one) <> '' AND btrim(partner_two) <> '');
ALTER TABLE public.weddings ADD CONSTRAINT wedding_slug_not_reserved CHECK (slug NOT IN ('new','admin','api','demo','www'));
