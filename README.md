# Gateway Adventist Center — Church Community Hub

A self-contained web application for church community life, leadership administration, pastoral care, and personal discipleship. Runs locally with Python 3 and SQLite — zero external dependencies required.

## Spaces Included

1. **Public Place** (Open to everyone)
   - Church announcements with pinning and categories
   - Interactive monthly church calendar (Sabbaths highlighted) and event schedule
   - Public Prayer Wall with pray-along counters and praise reports
   - Event Photo Gallery with full-screen lightbox viewer and photo upload

2. **Leadership Place** (Leaders only)
   - Church Directory for registering and searching Members, Seekers, and Visitors
   - Weekly Attendance recorder for the Church Secretary with live roster check-in, guest count, and attendance trend chart
   - Leadership Minutes archive and searchable Past Decisions Register

3. **Pastoral Place** (Confidential — Pastors only)
   - Priority follow-up tracker for members and seekers
   - Visitation Records linked to the Church Directory
   - Private Pastoral Notes with flagging

4. **Personal Place** (Available to everyone)
   - Prayer Journal to record prayers and answers to prayers
   - One-click option to publish/unpublish personal prayer requests to the Public Place (with optional anonymity and automatic sync when marked answered)
   - Daily Devotion Reading plan with personal reflection notes
   - Biblical Knowledge Inventory covering **FAST Study** (with interactive verse memory practice), **Adventist Identity**, and **How to Give Bible Study**

## Running the App

```bash
python3 server.py
```

Then open [http://127.0.0.1:8080](http://127.0.0.1:8080) in your browser. Use the profile switcher in the bottom-left sidebar to preview Public, Member, Secretary/Leader, and Pastor roles.
