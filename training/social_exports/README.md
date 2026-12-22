# Social Media Exports Folder

To add Victor Okafo's posts from **TikTok, Instagram, X/Twitter, or LinkedIn** in a 100% ToS-compliant way:

1. Drop any `.json`, `.csv`, `.txt`, or `.md` export file from those platforms into this folder (`training/social_exports/`).
   - LinkedIn: `Shares.csv` (`ShareCommentary` column is auto-detected)
   - X/Twitter, Instagram, TikTok: JSON/CSV with `text`, `caption`, `content`, or `full_text` fields, or plain `.txt` / `.md` separated by blank lines.
2. Run:
   ```bash
   python training/fetch_web_sources.py
   python training/build_dataset.py
   ```
3. All imported posts will automatically enter BOTH:
   - **Mindframe's live RAG + Brain Inspector** (`http://localhost:3000/admin`)
   - **Your QLoRA training dataset** (`training/data/train.jsonl` & `val.jsonl`)
