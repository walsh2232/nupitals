-- Authenticated members read and delete within their folder as before.
-- New objects must pass membership and image validation on the server.
drop policy "Members upload wedding photos" on storage.objects;
drop policy "Members update wedding photos" on storage.objects;
