ALTER TABLE public.wedding_plans
  ADD COLUMN status text NOT NULL DEFAULT 'active' CHECK (status IN ('pending','active','overdue','cancelled','finished')),
  ADD COLUMN provider_customer_id text,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
COMMENT ON COLUMN public.wedding_plans.provider_ref IS 'Payment provider subscription id; null for gifted Premium';

CREATE OR REPLACE FUNCTION public.is_premium(_wedding_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.wedding_plans WHERE wedding_id = _wedding_id AND status IN ('active','overdue'))
$$;