-- Compatibility rollback: disable the new classification and relationship guards before
-- reverting application code. Retain cycle assignments, intake intervals, context and history
-- for recovery; do not erase records or attempt to reconstruct historical links.
DROP TRIGGER IF EXISTS public_form_hiring_cycle ON public_form_submissions;
DROP TRIGGER IF EXISTS public_letter_cycle_guard ON public_form_letter_links;
DROP TRIGGER IF EXISTS public_cycle_move_guard ON public_form_submissions;
