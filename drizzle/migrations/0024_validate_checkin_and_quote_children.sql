CREATE OR REPLACE FUNCTION public.check_wedding_child()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'guests' THEN
    IF NOT EXISTS (SELECT 1 FROM public.households WHERE id = NEW.household_id AND wedding_id = NEW.wedding_id) THEN RAISE EXCEPTION 'Household belongs to another wedding'; END IF;
  ELSIF TG_TABLE_NAME IN ('event_invites','rsvp_responses','event_checkins') THEN
    IF NOT EXISTS (SELECT 1 FROM public.events WHERE id = NEW.event_id AND wedding_id = NEW.wedding_id) THEN
      IF TG_TABLE_NAME = 'event_checkins' THEN
        RAISE foreign_key_violation USING MESSAGE = 'Event belongs to another wedding';
      END IF;
      RAISE EXCEPTION 'Event belongs to another wedding';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.guests WHERE id = NEW.guest_id AND wedding_id = NEW.wedding_id) THEN
      IF TG_TABLE_NAME = 'event_checkins' THEN
        RAISE foreign_key_violation USING MESSAGE = 'Guest belongs to another wedding';
      END IF;
      RAISE EXCEPTION 'Guest belongs to another wedding';
    END IF;
  ELSIF TG_TABLE_NAME = 'vendor_quotes' THEN
    IF NOT EXISTS (SELECT 1 FROM public.plans WHERE id = NEW.vendor_id AND wedding_id = NEW.wedding_id AND kind = 'vendor') THEN
      RAISE foreign_key_violation USING MESSAGE = 'Vendor belongs to another wedding or is not a vendor';
    END IF;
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

CREATE TRIGGER check_child BEFORE INSERT OR UPDATE ON public.event_checkins
FOR EACH ROW EXECUTE FUNCTION public.check_wedding_child();

-- Let caller RLS reject unauthorized row writes before looking up their vendor.
CREATE TRIGGER check_child AFTER INSERT OR UPDATE ON public.vendor_quotes
FOR EACH ROW EXECUTE FUNCTION public.check_wedding_child();
