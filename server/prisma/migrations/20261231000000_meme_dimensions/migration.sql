-- How large the picture shows. Unknown for the ones that are there already, the site measures those.
ALTER TABLE "Meme" ADD COLUMN "width" INTEGER, ADD COLUMN "height" INTEGER;
