ALTER TABLE `post_versions` ADD `track_links` text DEFAULT '[]' NOT NULL;
--> statement-breakpoint
UPDATE post_versions
SET track_links = json_array(json_object('label', '', 'url', track_url))
WHERE track_url IS NOT NULL AND track_url <> '';
