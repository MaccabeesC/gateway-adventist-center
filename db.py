import hashlib
import os
import secrets
import shutil
import sqlite3
from datetime import datetime

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
LEGACY_DB_PATH = os.path.join(DATA_DIR, "church.db")
AUTH_SECRET_PATH = os.path.join(DATA_DIR, ".auth_secret")


def get_auth_secret():
    os.makedirs(DATA_DIR, exist_ok=True)
    if os.path.exists(AUTH_SECRET_PATH):
        with open(AUTH_SECRET_PATH, "r", encoding="utf-8") as f:
            s = f.read().strip()
            if s:
                return s
    s = secrets.token_hex(32)
    with open(AUTH_SECRET_PATH, "w", encoding="utf-8") as f:
        f.write(s)
    return s


def hash_password(raw_password):
    raw = (raw_password or "").strip()
    if not raw:
        return ""
    salt = secrets.token_hex(8)
    dk = hashlib.pbkdf2_hmac("sha256", raw.encode("utf-8"), salt.encode("utf-8"), 12000).hex()
    return f"pbkdf2${salt}${dk}"


def verify_password(raw_password, stored):
    raw = (raw_password or "").strip()
    stored = (stored or "").strip()
    if not stored:
        return True
    if stored.startswith("pbkdf2$"):
        parts = stored.split("$")
        if len(parts) != 3:
            return False
        _, salt, expected = parts
        dk = hashlib.pbkdf2_hmac("sha256", raw.encode("utf-8"), salt.encode("utf-8"), 12000).hex()
        return secrets.compare_digest(dk, expected)
    return secrets.compare_digest(raw, stored)

CONGREGATIONS = {
    "west": {
        "id": "west",
        "name": "West",
        "full_name": "Gateway West",
        "tagline": "Gateway Adventist Center — West Congregation",
        "accent": "#245747",
    },
    "city": {
        "id": "city",
        "name": "City",
        "full_name": "Gateway City",
        "tagline": "Gateway Adventist Center — City Congregation",
        "accent": "#274968",
    },
    "east": {
        "id": "east",
        "name": "East",
        "full_name": "Gateway East",
        "tagline": "Gateway Adventist Center — East Congregation",
        "accent": "#7A5230",
    },
    "lighthouse": {
        "id": "lighthouse",
        "name": "Lighthouse",
        "full_name": "Gateway Lighthouse",
        "tagline": "Gateway Adventist Center — Lighthouse Congregation",
        "accent": "#5E4370",
    },
}

CONGREGATION_ORDER = ["west", "city", "east", "lighthouse"]


def normalize_congregation(slug):
    s = (slug or "west").strip().lower()
    return s if s in CONGREGATIONS else "west"


def get_db_path(congregation="west"):
    slug = normalize_congregation(congregation)
    return os.path.join(DATA_DIR, f"church_{slug}.db")


def get_conn(congregation="west"):
    slug = normalize_congregation(congregation)
    os.makedirs(DATA_DIR, exist_ok=True)
    db_path = get_db_path(slug)
    # Preserve existing church.db as the West congregation database on first upgrade
    if slug == "west" and not os.path.exists(db_path) and os.path.exists(LEGACY_DB_PATH):
        shutil.copy2(LEGACY_DB_PATH, db_path)
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn


BIBLE_CURRICULUM = [
    # FAST Study
    (
        "fast",
        1,
        "Survival Kit: Assurance of Salvation",
        "FAST Foundations • Module 1",
        "1 John 5:11-13 | Romans 8:1 | Ephesians 2:8-9",
        "True discipleship starts with unshakable confidence in Christ's finished work. Salvation is a gift received by faith, not earned by human merit. When we receive the Son, we have eternal life right now and stand free from condemnation.",
        "Memory Practice:\n• 1 John 5:11-12 — 'And this is the testimony: that God has given us eternal life, and this life is in His Son. He who has the Son has life.'\n• Ephesians 2:8-9 — 'For by grace you have been saved through faith, and that not of yourselves; it is the gift of God.'\n\nApplication Checklist:\n1. Recite 1 John 5:11-13 aloud three times without looking.\n2. Write a 2-sentence testimony of what grace means to you.\n3. Share one assurance verse with a friend this week.",
    ),
    (
        "fast",
        2,
        "Daily Walk: Prayer & Quiet Time",
        "FAST Foundations • Module 2",
        "Mark 1:35 | Philippians 4:6-7 | 1 John 5:14-15",
        "Just as Jesus rose early to commune with the Father in a solitary place, a thriving spiritual life is sustained by unhurried daily conversation with God. Prayer shifts our burdens onto Christ and guards our hearts with His peace.",
        "Memory Practice:\n• Philippians 4:6-7 — 'Be anxious for nothing, but in everything by prayer and supplication, with thanksgiving, let your requests be made known to God.'\n• Mark 1:35 — 'Now in the morning, having risen a long while before daylight, He went out and departed to a solitary place; and there He prayed.'\n\nPractical Rhythm (ACTS):\n• Adoration — Praise God for who He is\n• Confession — Honesty before grace\n• Thanksgiving — Recall answered prayers\n• Supplication — Intercede for others and yourself",
    ),
    (
        "fast",
        3,
        "Word of Power: Studying & Memorizing Scripture",
        "FAST Foundations • Module 3",
        "Psalm 119:11 | 2 Timothy 3:16-17 | Joshua 1:8",
        "Hiding God's Word in the heart transforms the mind and equips us for every good work. Scripture memory isn't just academic recall—it gives the Holy Spirit living promises to bring to remembrance in moments of need and witness.",
        "FAST Memory Method:\n1. Read the verse in context first.\n2. Say the reference, then the text, then the reference again.\n3. Review daily for 7 days, then weekly for a month.\n4. Pray the verse back to God in your own words.\n\nKey Verses:\n• Psalm 119:11 — 'Your word I have hidden in my heart, that I might not sin against You.'\n• 2 Timothy 3:16-17 — 'All Scripture is given by inspiration of God...'",
    ),
    (
        "fast",
        4,
        "Victory Over Temptation",
        "FAST Foundations • Module 4",
        "1 Corinthians 10:13 | James 4:7 | Jude 1:24",
        "Temptation itself is not sin—even Jesus was tempted in all points like us yet without sin. God promises never to allow a test beyond what His grace can sustain, and He always provides a way of escape through surrender and His Word.",
        "Memory Practice:\n• 1 Corinthians 10:13 — 'No temptation has overtaken you except such as is common to man; but God is faithful...'\n• James 4:7 — 'Therefore submit to God. Resist the devil and he will flee from you.'\n\nAction Steps:\n1. Identify one recurring trigger and plan a scripture response.\n2. Memorize Jude 1:24 as a promise of Christ's keeping power.",
    ),
    (
        "fast",
        5,
        "Abiding in Christ & the Holy Spirit",
        "FAST Foundations • Module 5",
        "John 15:5 | Galatians 5:22-23 | Zechariah 4:6",
        "Christian character cannot be manufactured by willpower alone. Like a branch connected to the vine, fruitfulness flows naturally from abiding in Jesus and walking daily in the Spirit.",
        "Memory Practice:\n• John 15:5 — 'I am the vine, you are the branches. He who abides in Me, and I in him, bears much fruit.'\n• Galatians 5:22-23 — 'But the fruit of the Spirit is love, joy, peace, longsuffering, kindness, goodness, faithfulness, gentleness, self-control.'\n\nReflection:\nAsk God which fruit of the Spirit He wants to grow in your relationships this week.",
    ),
    (
        "fast",
        6,
        "Ambassadors for Christ: Witnessing & Discipleship",
        "FAST Foundations • Module 6",
        "Matthew 28:18-20 | 1 Peter 3:15 | 2 Corinthians 5:20",
        "Every believer is called to be a gentle, hopeful witness. Discipleship means walking alongside seekers with warmth, authenticity, and readiness to share the reason for the hope within us.",
        "Memory Practice:\n• 1 Peter 3:15 — 'Always be ready to give a defense to everyone who asks you a reason for the hope that is in you, with meekness and fear.'\n• Matthew 28:19-20 — 'Go therefore and make disciples of all the nations... and lo, I am with you always.'\n\nPractice:\nPray for 3 friends or neighbors by name this week and look for one natural act of kindness.",
    ),
    # Adventist Identity
    (
        "identity",
        1,
        "Sola Scriptura: The Living Word of God",
        "Adventist Identity • Pillar 1",
        "2 Timothy 3:16-17 | Isaiah 8:20 | John 5:39",
        "Seventh-day Adventists hold the Bible—Old and New Testaments—as the infallible revelation of God's will, the supreme standard of character, and the authoritative test of all doctrine and experience. All Scripture points to Jesus Christ.",
        "Core Study Points:\n• Inspiration: Holy men spoke as moved by the Holy Spirit (2 Peter 1:21).\n• Unity of Scripture: Compare Scripture with Scripture (Isaiah 28:10).\n• Christ-Centered Lens: 'These are they which testify of Me' (John 5:39).\n\nDiscussion Prompt:\nHow does letting Scripture interpret Scripture protect us from cherry-picking verses?",
    ),
    (
        "identity",
        2,
        "The Sabbath: Creation, Rest & Delight",
        "Adventist Identity • Pillar 2",
        "Genesis 2:1-3 | Exodus 20:8-11 | Mark 2:27-28 | Isaiah 58:13-14",
        "Instituted at Creation before sin entered the world, the seventh-day Sabbath is a sanctuary in time—a weekly celebration of God as Creator and Redeemer. Jesus affirmed that 'the Sabbath was made for man' as a day of joy, healing, worship, and fellowship.",
        "Core Study Points:\n• Origin: Blessed and sanctified at Creation (Genesis 2:1-3).\n• Perpetual Sign: Part of God's moral law of love (Exodus 20:8-11; Ezekiel 20:12).\n• Jesus' Example: Luke 4:16 shows His custom of Sabbath worship and mercy.\n• Eternal Continuity: Isaiah 66:22-23 points to Sabbath worship in the New Earth.\n\nPractical Joy:\nPlan Friday sunset preparation so Sabbath feels restful, unhurried, and restorative.",
    ),
    (
        "identity",
        3,
        "The Heavenly Sanctuary & Christ Our High Priest",
        "Adventist Identity • Pillar 3",
        "Hebrews 8:1-2 | Hebrews 4:14-16 | Daniel 8:14 | Leviticus 16",
        "The earthly sanctuary was a living parable of the plan of salvation. Today, Jesus ministers in the true heavenly sanctuary as our sympathetic High Priest—applying His once-for-all sacrifice, interceding for us, and vindicating God's character before the universe.",
        "Core Study Points:\n• The Courtyard: The Cross (Lamb of God) & Baptism (Laver).\n• The Holy Place: Christ our Bread of Life, Light of the World, and Intercessor.\n• The Most Holy Place: God's Law of Love beneath the Mercy Seat, and the final cleansing/judgment work culminating in Christ's return.\n\nEncouragement:\nHebrews 4:16 invites us to come boldly to the throne of grace!",
    ),
    (
        "identity",
        4,
        "The Second Coming & The Sleep of Death",
        "Adventist Identity • Pillar 4",
        "John 14:1-3 | 1 Thessalonians 4:16-17 | Ecclesiastes 9:5 | John 11:11-14",
        "The blessed hope of the church is the literal, visible, worldwide return of Jesus Christ. Until the resurrection morning, Scripture describes death as a peaceful, unconscious sleep—removing fear and anchoring our hope in Christ, the Resurrection and the Life.",
        "Core Study Points:\n• Holistic View of Humanity: Dust + breath of life = living soul (Genesis 2:7).\n• Death as Sleep: Jesus called Lazarus' death 'sleep' (John 11:11-14); the dead know nothing (Ecclesiastes 9:5).\n• Visible Return: Every eye shall see Him (Revelation 1:7; Acts 1:11).\n• Reunion: The dead in Christ rise first, and we will always be with the Lord (1 Thess 4:16-17).",
    ),
    (
        "identity",
        5,
        "The Three Angels' Messages & Prophetic Heritage",
        "Adventist Identity • Pillar 5",
        "Revelation 14:6-12 | Daniel 2 | Daniel 7",
        "Revelation 14 presents the 'everlasting gospel' going to every nation, tribe, tongue, and people. Rather than a message of fear, it is God's final appeal of love: worship the Creator, come out of spiritual confusion, and hold fast to the faith of Jesus.",
        "Core Study Points:\n• First Angel (Rev 14:6-7): Everlasting gospel, judgment hour, call to worship the Creator.\n• Second Angel (Rev 14:8): Discernment against false systems that obscure God's grace.\n• Third Angel (Rev 14:9-12): Loyalty to Christ—'Here are those who keep the commandments of God and the faith of Jesus.'",
    ),
    (
        "identity",
        6,
        "Wholistic Health & Faithful Stewardship",
        "Adventist Identity • Pillar 6",
        "1 Corinthians 6:19-20 | 3 John 1:2 | Malachi 3:10 | Romans 12:1",
        "Because God created us as whole beings—body, mind, and spirit—caring for our health, time, talents, environment, and resources is an act of joyful worship and gratitude.",
        "NEWSTART Principles:\n• Nutrition (wholesome plant-forward nourishment)\n• Exercise • Water • Sunlight • Temperance • Air • Rest • Trust in God\n\nStewardship Reflection:\nEverything we have belongs to God; faithful tithing and generous offerings support His mission.",
    ),
    (
        "identity",
        7,
        "The Gift of Prophecy & Remnant Mission",
        "Adventist Identity • Pillar 7",
        "Revelation 12:17 | Revelation 19:10 | 1 Thessalonians 5:19-21",
        "Scripture promises that spiritual gifts, including the gift of prophecy, remain active in the church until Christ returns. Adventists recognize this gift manifested in the ministry of Ellen G. White—always viewed as a 'lesser light' leading people back to the 'greater light' of the Bible.",
        "Biblical Tests of a Prophet:\n1. Agreement with Scripture (Isaiah 8:20)\n2. Uplifts Jesus Christ in the flesh (1 John 4:2)\n3. Fulfillment of predictions (Jeremiah 28:9)\n4. Spiritual fruit (Matthew 7:16-20)",
    ),
    # How to Give Bible Study
    (
        "bible_study",
        1,
        "Preparing Your Heart: Prayer, Humility & Listening",
        "Bible Study Toolkit • Step 1",
        "James 1:5 | John 16:13 | Proverbs 18:13",
        "Giving a Bible study isn't about knowing every theological answer—it's about introducing a friend to Jesus and letting the Holy Spirit be the true Teacher. Approach every session bathed in prayer, warmth, and genuine curiosity.",
        "Before Every Study:\n1. Pray specifically for the seeker by name and ask the Holy Spirit for sensitivity.\n2. Review the passage yourself so your heart is fresh with it.\n3. Keep the setting relaxed and punctual (aim for 40-50 minutes).\n4. Remember: Listening well builds twice as much trust as lecturing.",
    ),
    (
        "bible_study",
        2,
        "Building Friendship & Discovering Spiritual Needs",
        "Bible Study Toolkit • Step 2",
        "John 4:7-15 | 1 Thessalonians 2:8 | Colossians 4:5-6",
        "Following Christ's method alone—mingling with people, showing sympathy, ministering to needs, winning confidence, and then inviting them to follow Him. Great Bible studies grow naturally out of authentic care.",
        "Conversation Starters:\n• 'What has been giving you peace—or weighing on your mind—lately?'\n• 'Have you ever read through one of the Gospels together with a friend?'\n• 'I'd love to explore what the Bible says about hope/peace over coffee sometime—no pressure at all.'\n\nTip: Always start with topics the seeker actually cares about (peace, purpose, prayer, Jesus) before moving to deeper doctrinal studies.",
    ),
    (
        "bible_study",
        3,
        "The 5-Step Christ-Centered Study Structure",
        "Bible Study Toolkit • Step 3",
        "Luke 24:27 | Nehemiah 8:8 | Acts 8:30-35",
        "A clear, repeatable structure keeps studies engaging, participatory, and anchored in Scripture rather than opinions.",
        "The 5-Step Flow (45 mins):\n1. Warm Welcome & Check-in (5-8 min): Catch up on life, follow up on last week's prayer.\n2. Short Opening Prayer (1 min): Simple, natural, non-preachy.\n3. Read Together (20-25 min): Have the seeker read the verses aloud. Ask open questions:\n   • 'What stands out to you in this verse?'\n   • 'What does this show us about God's character?'\n4. Personal Application (5-8 min): 'How does this promise speak to your week?'\n5. Closing Prayer & Next Step (3 min): Pray for their requests and confirm next week's time.",
    ),
    (
        "bible_study",
        4,
        "Handling Difficult Questions Gracefully",
        "Bible Study Toolkit • Step 4",
        "Colossians 4:6 | 2 Timothy 2:24-25 | 1 Peter 3:15",
        "Never fear saying, 'That is a great question—let's research it together and look at it next week!' Honesty builds credibility, while arguing destroys openness.",
        "4 Golden Rules:\n1. Affirm the questioner ('I'm glad you asked that').\n2. Avoid rabbit trails—write off-topic questions on a 'Parking Lot' card to cover in a dedicated study.\n3. Let the Bible answer rather than debating opinions.\n4. Always tie every doctrine back to the love and character of Jesus.",
    ),
    (
        "bible_study",
        5,
        "Leading to Decisions & Gentle Appeals",
        "Bible Study Toolkit • Step 5",
        "Joshua 24:15 | Revelation 3:20 | Acts 22:16",
        "Truth is meant to be experienced, not merely admired. Every study should gently invite a response—from a small weekly step of faith to ultimately giving one's life to Jesus in baptism.",
        "Natural Decision Questions:\n• Clarity: 'Does what we read today make sense?'\n• Value: 'Do you see how God's promise here is good for your life?'\n• Action: 'Is there anything holding you back from taking this step with Jesus?'\n• Prayer: 'Would you like us to pray together right now asking Jesus for strength?'\n\nNever pressure or guilt—love always respects freedom of choice.",
    ),
    (
        "bible_study",
        6,
        "10-Lesson Ready-to-Use Bible Study Series",
        "Bible Study Toolkit • Reference Guide",
        "Matthew 11:28-30 | John 3:16 | Revelation 21:1-5",
        "A complete, tested 10-study journey taking a seeker from discovering the trustworthiness of Scripture and the heart of Jesus to walking in full discipleship.",
        "10-Study Roadmap:\n1. Can We Trust the Bible? (2 Tim 3:16; Daniel 2; Isa 46:9-10)\n2. Who Is God Really Like? (John 14:9; 1 John 4:8; Luke 15)\n3. Why Is There Suffering? (Gen 1-3; Rev 12:7-9; John 10:10)\n4. The Cross & Assurance of Grace (Rom 3:23; Rom 6:23; Eph 2:8-9; 1 John 5:11-13)\n5. Talking With God & Growing Daily (Matt 6:5-13; Phil 4:6-7; John 15:5)\n6. Jesus Is Coming Again! (John 14:1-3; Matt 24; 1 Thess 4:16-17)\n7. Hope Beyond the Grave (Gen 2:7; Eccl 9:5; John 11:11-14; 1 Cor 15:51-55)\n8. God's Law of Love & The Sabbath Gift (Exod 20; Matt 22:37-40; Mark 2:27-28; Gen 2:1-3)\n9. Living Whole: Health, Stewardship & Community (1 Cor 6:19-20; Acts 2:42-47; Mal 3:10)\n10. Following Jesus All the Way: Baptism & Mission (Rom 6:3-5; Matt 28:18-20; Acts 2:38)",
    ),
]

SHARED_DEVOTIONS = [
    (1, "A Sanctuary in Time", "Mark 2:27-28", "And He said to them, 'The Sabbath was made for man, and not man for the Sabbath. Therefore the Son of Man is also Lord of the Sabbath.'", "In a culture that measures our worth by constant productivity, God interrupts our hurry with a weekly invitation to breathe. Before sin ever fractured the world, God carved out the seventh day—not as a rigid burden, but as a palace in time where our souls remember who made us and who holds us.", "What hurried worry or unfinished task can you intentionally lay down before God today?", "Lord of the Sabbath, quiet the noise within me and teach my soul to rest securely in Your unfailing love."),
    (2, "The Quiet Power of Abiding", "John 15:4-5", "Abide in Me, and I in you. As the branch cannot bear fruit of itself, unless it abides in the vine, neither can you, unless you abide in Me.", "Have you ever watched a branch strain and sweat to push out a grape? Of course not. Its only job is to stay connected to the vine. Stay close to Jesus in His Word and prayer, and the fruit of love, joy, and patience will grow naturally.", "Where in your life have you been striving in your own strength instead of simply staying connected to Jesus?", "Jesus, True Vine, keep me rooted in Your Word today so that Your gentle life flows through mine."),
    (3, "Mercy at the Throne of Grace", "Hebrews 4:15-16", "For we do not have a High Priest who cannot sympathize with our weaknesses... Let us therefore come boldly to the throne of grace, that we may obtain mercy and find grace to help in time of need.", "Sometimes we hesitate to pray when we feel spiritually weak or distracted. Yet Scripture paints the opposite picture: our Heavenly High Priest knows human frailty firsthand. The throne of heaven is a throne of grace, open especially for our 'time of need.'", "What weakness or struggle can you bring honestly to Jesus right now, trusting His sympathy?", "Compassionate High Priest, thank You that I do not have to pretend before You. Meet me with mercy right where I am."),
    (4, "Hidden Treasure in the Heart", "Psalm 119:11, 105", "Your word I have hidden in my heart, that I might not sin against You... Your word is a lamp to my feet and a light to my path.", "Notice that God's Word is described as a lamp to our feet—not a stadium floodlight showing ten miles down the road. Often God gives us just enough light for the next faithful step.", "Which single Scripture promise feels like a lamp for the step right in front of you this week?", "Father, plant Your Word deeply in my mind and heart today, and light the very next step You want me to take."),
    (5, "Christ's Method of Kindness", "Colossians 4:5-6", "Walk in wisdom toward those who are outside, redeeming the time. Let your speech always be with grace, seasoned with salt, that you may know how you ought to answer each one.", "Sharing our faith begins long before we open a Bible study guide. It begins with unhurried kindness, attentive listening, and speech seasoned with grace.", "Who is one neighbor, coworker, or family member you can encourage with a thoughtful act of kindness today?", "Lord, open my eyes to see the people around me the way You see them, and fill my words with grace."),
    (6, "The Peace That Guards the Heart", "Philippians 4:6-7", "Be anxious for nothing, but in everything by prayer and supplication, with thanksgiving, let your requests be made known to God; and the peace of God, which surpasses all understanding, will guard your hearts and minds through Christ Jesus.", "Paul uses a vivid word for 'guard'—like a faithful sentry standing watch at the gate of a city. Gratitude-filled prayer hands over the watch to God.", "Name three specific things you are grateful for today, alongside one request you are placing in God's hands.", "Prince of Peace, stand guard over my heart and mind today as I trade my anxiety for thanksgiving."),
    (7, "He Calls Us by Name", "Isaiah 43:1-2", "Fear not, for I have redeemed you; I have called you by your name; You are Mine. When you pass through the waters, I will be with you.", "God does not promise a life without deep waters or testing seasons, but He makes an unbreakable promise: we never walk through them alone.", "How does remembering that God knows you by name change how you face today's challenges?", "Redeemer, thank You that I belong to You. Walk beside me through every deep water today."),
    (8, "The Blessed Hope", "John 14:1-3", "Let not your heart be troubled; you believe in God, believe also in Me... I will come again and receive you to Myself; that where I am, there you may be also.", "The Second Coming is not primarily a timeline puzzle—it is a love story reaching its reunion. Jesus Himself longs for the day when separation, grief, and shadows vanish forever.", "How can living with hopeful anticipation of Jesus' return bring fresh courage into your everyday routine?", "Lord Jesus, lift my eyes beyond today's headlines to the bright hope of Your soon return."),
]


def init_all_dbs():
    for slug in CONGREGATION_ORDER:
        init_db(slug)


def init_db(congregation="west"):
    slug = normalize_congregation(congregation)
    conn = get_conn(slug)
    cur = conn.cursor()

    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('public', 'member', 'leader', 'elder', 'pastor')),
            roles TEXT NOT NULL DEFAULT '',
            position TEXT DEFAULT '',
            title TEXT DEFAULT '',
            email TEXT DEFAULT '',
            avatar_initials TEXT NOT NULL,
            pin TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS announcements (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            body TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'General',
            pinned INTEGER NOT NULL DEFAULT 0,
            image_path TEXT DEFAULT '',
            author_name TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            event_date TEXT NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT DEFAULT '',
            location TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Worship',
            description TEXT DEFAULT '',
            created_by TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS public_prayers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            body TEXT NOT NULL,
            author_name TEXT NOT NULL,
            is_anonymous INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'answered')),
            answer_note TEXT DEFAULT '',
            pray_count INTEGER NOT NULL DEFAULT 0,
            source_personal_id INTEGER DEFAULT NULL,
            created_at TEXT NOT NULL,
            answered_at TEXT DEFAULT NULL
        );

        CREATE TABLE IF NOT EXISTS photos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            event_name TEXT NOT NULL,
            event_date TEXT NOT NULL,
            caption TEXT DEFAULT '',
            file_path TEXT NOT NULL,
            uploaded_by TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS directory_people (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'Member' CHECK(status IN ('Member', 'Seeker', 'Visitor', 'Inactive')),
            email TEXT DEFAULT '',
            phone TEXT DEFAULT '',
            address TEXT DEFAULT '',
            household TEXT DEFAULT '',
            birthday TEXT DEFAULT '',
            baptism_date TEXT DEFAULT '',
            ministries TEXT DEFAULT '',
            seeker_stage TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS attendance_sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            service_date TEXT NOT NULL,
            service_type TEXT NOT NULL,
            visitor_count INTEGER NOT NULL DEFAULT 0,
            notes TEXT DEFAULT '',
            recorded_by TEXT NOT NULL,
            created_at TEXT NOT NULL,
            UNIQUE(service_date, service_type)
        );

        CREATE TABLE IF NOT EXISTS attendance_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id INTEGER NOT NULL,
            person_id INTEGER NOT NULL,
            present INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (session_id) REFERENCES attendance_sessions(id) ON DELETE CASCADE,
            FOREIGN KEY (person_id) REFERENCES directory_people(id) ON DELETE CASCADE,
            UNIQUE(session_id, person_id)
        );

        CREATE TABLE IF NOT EXISTS leadership_minutes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            meeting_date TEXT NOT NULL,
            meeting_type TEXT NOT NULL DEFAULT 'Church Board',
            attendees TEXT DEFAULT '',
            secretary TEXT NOT NULL,
            summary TEXT DEFAULT '',
            body TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS leadership_decisions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            minute_id INTEGER DEFAULT NULL,
            motion_number TEXT NOT NULL,
            title TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Ministry',
            outcome TEXT NOT NULL DEFAULT 'Carried',
            status TEXT NOT NULL DEFAULT 'Active',
            owner TEXT DEFAULT '',
            decision_date TEXT NOT NULL,
            due_date TEXT DEFAULT '',
            priority TEXT NOT NULL DEFAULT 'Normal',
            details TEXT DEFAULT '',
            FOREIGN KEY (minute_id) REFERENCES leadership_minutes(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS pastoral_visits (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            person_id INTEGER NOT NULL,
            visit_date TEXT NOT NULL,
            visit_type TEXT NOT NULL DEFAULT 'Home Visit',
            visitors TEXT NOT NULL,
            summary TEXT NOT NULL,
            prayer_points TEXT DEFAULT '',
            follow_up_date TEXT DEFAULT '',
            follow_up_status TEXT NOT NULL DEFAULT 'Completed' CHECK(follow_up_status IN ('Needs Follow-up', 'Scheduled', 'Completed')),
            created_by TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (person_id) REFERENCES directory_people(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS pastoral_notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            person_id INTEGER NOT NULL,
            category TEXT NOT NULL DEFAULT 'Care Note',
            note TEXT NOT NULL,
            is_flagged INTEGER NOT NULL DEFAULT 0,
            created_by TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (person_id) REFERENCES directory_people(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS personal_prayers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            body TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Personal',
            status TEXT NOT NULL DEFAULT 'praying' CHECK(status IN ('praying', 'answered')),
            answer_note TEXT DEFAULT '',
            is_published INTEGER NOT NULL DEFAULT 0,
            publish_anonymous INTEGER NOT NULL DEFAULT 0,
            public_prayer_id INTEGER DEFAULT NULL,
            created_at TEXT NOT NULL,
            answered_at TEXT DEFAULT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS devotions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            day_number INTEGER NOT NULL UNIQUE,
            title TEXT NOT NULL,
            scripture_ref TEXT NOT NULL,
            scripture_text TEXT NOT NULL,
            content TEXT NOT NULL,
            reflection_question TEXT NOT NULL,
            prayer_prompt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS devotion_entries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            devotion_id INTEGER NOT NULL,
            completed INTEGER NOT NULL DEFAULT 0,
            reflection_note TEXT DEFAULT '',
            updated_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (devotion_id) REFERENCES devotions(id) ON DELETE CASCADE,
            UNIQUE(user_id, devotion_id)
        );

        CREATE TABLE IF NOT EXISTS space_settings (
            place TEXT PRIMARY KEY CHECK(place IN ('public', 'personal', 'leadership', 'pastoral')),
            banner_image TEXT DEFAULT '',
            updated_by TEXT DEFAULT '',
            updated_at TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS bible_inventory (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            module_key TEXT NOT NULL DEFAULT '',
            track TEXT NOT NULL CHECK(track IN ('fast', 'identity', 'bible_study')),
            title TEXT NOT NULL,
            subtitle TEXT DEFAULT '',
            key_verses TEXT DEFAULT '',
            content TEXT DEFAULT '',
            study_guide TEXT DEFAULT '',
            status TEXT NOT NULL DEFAULT 'not_started' CHECK(status IN ('not_started', 'studying', 'mastered')),
            personal_notes TEXT DEFAULT '',
            is_custom INTEGER NOT NULL DEFAULT 0,
            sort_order INTEGER NOT NULL DEFAULT 100,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS sabbath_bulletins (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sabbath_date TEXT NOT NULL,
            friday_sunset TEXT DEFAULT '19:54',
            sabbath_sunset TEXT DEFAULT '19:55',
            sabbath_school_time TEXT DEFAULT '09:30',
            worship_time TEXT DEFAULT '11:00',
            speaker TEXT NOT NULL DEFAULT '',
            sermon_title TEXT NOT NULL DEFAULT '',
            scripture_reading TEXT DEFAULT '',
            opening_hymn TEXT DEFAULT '',
            closing_hymn TEXT DEFAULT '',
            order_of_worship TEXT DEFAULT '',
            sermon_link TEXT DEFAULT '',
            updated_by TEXT DEFAULT '',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sermons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sermon_date TEXT NOT NULL,
            title TEXT NOT NULL,
            speaker TEXT NOT NULL,
            scripture TEXT DEFAULT '',
            series TEXT DEFAULT '',
            media_url TEXT DEFAULT '',
            summary TEXT DEFAULT '',
            created_by TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS duty_rosters (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sabbath_date TEXT NOT NULL,
            speaker TEXT DEFAULT '',
            elder_host TEXT DEFAULT '',
            song_leader TEXT DEFAULT '',
            pianist TEXT DEFAULT '',
            av_tech TEXT DEFAULT '',
            deacons TEXT DEFAULT '',
            childrens_story TEXT DEFAULT '',
            hospitality TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            updated_by TEXT DEFAULT '',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS discipleship_studies (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            friend_name TEXT NOT NULL,
            current_lesson TEXT DEFAULT 'Lesson 1',
            meeting_schedule TEXT DEFAULT '',
            questions_notes TEXT DEFAULT '',
            prayer_focus TEXT DEFAULT '',
            status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Baptism Prep', 'Completed', 'Paused')),
            updated_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS congregation_info (
            id INTEGER PRIMARY KEY CHECK(id = 1),
            address TEXT DEFAULT '',
            map_url TEXT DEFAULT '',
            service_times TEXT DEFAULT '',
            kids_info TEXT DEFAULT '',
            parking_info TEXT DEFAULT '',
            welcome_note TEXT DEFAULT '',
            egiving_url TEXT DEFAULT 'https://egiving.org.au',
            updated_by TEXT DEFAULT '',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS event_rsvps (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            email TEXT DEFAULT '',
            guests_count INTEGER NOT NULL DEFAULT 1,
            note TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS prayer_encouragements (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            prayer_id INTEGER NOT NULL,
            author_name TEXT NOT NULL,
            verse_ref TEXT DEFAULT '',
            message TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (prayer_id) REFERENCES public_prayers(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS ministries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Fellowship',
            schedule TEXT DEFAULT '',
            location TEXT DEFAULT '',
            leader_name TEXT DEFAULT '',
            description TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS team_members (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            role_title TEXT NOT NULL,
            bio TEXT DEFAULT '',
            photo_path TEXT DEFAULT '',
            email TEXT DEFAULT '',
            sort_order INTEGER NOT NULL DEFAULT 10,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS connect_cards (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            person_id INTEGER DEFAULT NULL,
            full_name TEXT NOT NULL,
            email TEXT DEFAULT '',
            phone TEXT DEFAULT '',
            interests TEXT DEFAULT '',
            want_bible_study INTEGER NOT NULL DEFAULT 0,
            message TEXT DEFAULT '',
            status TEXT NOT NULL DEFAULT 'New' CHECK(status IN ('New', 'Welcomed', 'Connected')),
            assigned_to TEXT DEFAULT '',
            follow_up_notes TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (person_id) REFERENCES directory_people(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS membership_transfers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            member_name TEXT NOT NULL,
            transfer_type TEXT NOT NULL DEFAULT 'Transfer In' CHECK(transfer_type IN ('Transfer In', 'Transfer Out', 'Baptism', 'Profession of Faith')),
            other_church TEXT DEFAULT '',
            first_reading_date TEXT DEFAULT '',
            second_reading_date TEXT DEFAULT '',
            status TEXT NOT NULL DEFAULT 'First Reading' CHECK(status IN ('Requested', 'First Reading', 'Second Reading', 'Voted & Completed', 'Withdrawn')),
            clerk_notes TEXT DEFAULT '',
            updated_by TEXT DEFAULT '',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS finance_budgets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            fiscal_year TEXT NOT NULL DEFAULT '2026',
            department TEXT NOT NULL,
            annual_budget REAL NOT NULL DEFAULT 0,
            notes TEXT DEFAULT '',
            updated_at TEXT NOT NULL,
            UNIQUE(fiscal_year, department)
        );

        CREATE TABLE IF NOT EXISTS finance_transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tx_date TEXT NOT NULL,
            tx_type TEXT NOT NULL CHECK(tx_type IN ('Offering', 'Expense')),
            department TEXT NOT NULL,
            description TEXT NOT NULL,
            amount REAL NOT NULL,
            reference TEXT DEFAULT '',
            recorded_by TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS volunteer_clearances (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            person_name TEXT NOT NULL,
            ministry_role TEXT NOT NULL DEFAULT '',
            wwcc_number TEXT DEFAULT '',
            wwcc_expiry TEXT DEFAULT '',
            adsafe_status TEXT NOT NULL DEFAULT 'Completed' CHECK(adsafe_status IN ('Completed', 'Expiring Soon', 'Pending', 'Expired')),
            adsafe_date TEXT DEFAULT '',
            first_aid_expiry TEXT DEFAULT '',
            food_safety_expiry TEXT DEFAULT '',
            verified_by TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS church_officers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            position_key TEXT NOT NULL,
            position_label TEXT NOT NULL,
            person_name TEXT DEFAULT '',
            email TEXT DEFAULT '',
            phone TEXT DEFAULT '',
            term_year TEXT NOT NULL DEFAULT '2026-2027',
            notes TEXT DEFAULT '',
            sort_order INTEGER NOT NULL DEFAULT 10,
            updated_by TEXT DEFAULT '',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS care_groups (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            leader_name TEXT NOT NULL DEFAULT '',
            co_leader TEXT DEFAULT '',
            schedule TEXT DEFAULT '',
            location TEXT DEFAULT '',
            study_topic TEXT DEFAULT '',
            members_list TEXT DEFAULT '',
            last_meeting_date TEXT DEFAULT '',
            last_attendance INTEGER NOT NULL DEFAULT 0,
            prayer_notes TEXT DEFAULT '',
            status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Multiplying', 'On Break')),
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS care_group_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            group_id INTEGER NOT NULL,
            meeting_date TEXT NOT NULL,
            attendance_count INTEGER NOT NULL DEFAULT 0,
            topic TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            logged_by TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY (group_id) REFERENCES care_groups(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS care_group_members (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            group_id INTEGER NOT NULL,
            user_id INTEGER DEFAULT NULL,
            member_name TEXT NOT NULL,
            email TEXT DEFAULT '',
            phone TEXT DEFAULT '',
            note TEXT DEFAULT '',
            joined_at TEXT NOT NULL,
            FOREIGN KEY (group_id) REFERENCES care_groups(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS sabbath_school_classes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            class_name TEXT NOT NULL,
            division TEXT NOT NULL DEFAULT 'Adult',
            room TEXT DEFAULT '',
            lead_teacher TEXT DEFAULT '',
            backup_teacher TEXT DEFAULT '',
            next_sabbath_teacher TEXT DEFAULT '',
            quarterly_guide TEXT DEFAULT '',
            avg_attendance INTEGER NOT NULL DEFAULT 0,
            notes TEXT DEFAULT '',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sabbath_school_enrollments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            class_id INTEGER NOT NULL,
            quarter TEXT NOT NULL DEFAULT '2026 Q4',
            user_id INTEGER DEFAULT NULL,
            member_name TEXT NOT NULL,
            email TEXT DEFAULT '',
            note TEXT DEFAULT '',
            updated_at TEXT NOT NULL,
            FOREIGN KEY (class_id) REFERENCES sabbath_school_classes(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS ministry_roadmap (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            plan_year TEXT NOT NULL DEFAULT '2027',
            quarter TEXT NOT NULL DEFAULT 'Q1' CHECK(quarter IN ('Q1', 'Q2', 'Q3', 'Q4')),
            title TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Evangelism',
            target_date TEXT DEFAULT '',
            lead_coordinator TEXT DEFAULT '',
            estimated_budget REAL NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'Planned' CHECK(status IN ('Planned', 'Approved', 'In Progress', 'Completed')),
            published_event_id INTEGER DEFAULT NULL,
            notes TEXT DEFAULT '',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS room_bookings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            room_name TEXT NOT NULL,
            booking_date TEXT NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            purpose TEXT NOT NULL,
            ministry TEXT DEFAULT '',
            booked_by TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS church_assets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            item_name TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Keys',
            holder_name TEXT DEFAULT '',
            location TEXT DEFAULT '',
            condition TEXT NOT NULL DEFAULT 'Good' CHECK(condition IN ('Good', 'Checked Out', 'Needs Attention')),
            notes TEXT DEFAULT '',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS qa_questions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER DEFAULT NULL,
            title TEXT NOT NULL,
            body TEXT DEFAULT '',
            category TEXT NOT NULL DEFAULT 'Bible & Doctrine',
            author_name TEXT NOT NULL DEFAULT 'Guest Visitor',
            is_anonymous INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'answered')),
            upvotes INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS qa_answers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            question_id INTEGER NOT NULL,
            user_id INTEGER DEFAULT NULL,
            author_name TEXT NOT NULL DEFAULT 'Guest Visitor',
            author_role TEXT NOT NULL DEFAULT 'public',
            author_position TEXT DEFAULT '',
            body TEXT NOT NULL,
            scripture_ref TEXT DEFAULT '',
            is_official INTEGER NOT NULL DEFAULT 0,
            helpful_count INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            FOREIGN KEY (question_id) REFERENCES qa_questions(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS sermon_notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            sermon_date TEXT NOT NULL,
            sermon_title TEXT NOT NULL,
            speaker TEXT DEFAULT '',
            scripture TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            takeaway TEXT DEFAULT '',
            action_step TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS duty_confirmations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            roster_id INTEGER NOT NULL,
            user_id INTEGER DEFAULT NULL,
            member_name TEXT NOT NULL,
            role_slot TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'Confirmed' CHECK(status IN ('Confirmed', 'Swap Requested')),
            note TEXT DEFAULT '',
            updated_at TEXT NOT NULL,
            FOREIGN KEY (roster_id) REFERENCES duty_rosters(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS gratitude_entries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            entry_date TEXT NOT NULL,
            note TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS memory_progress (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            verse_ref TEXT NOT NULL,
            verse_text TEXT NOT NULL,
            theme TEXT DEFAULT 'FAST Foundations',
            mastery TEXT NOT NULL DEFAULT 'learning' CHECK(mastery IN ('learning', 'practicing', 'memorized')),
            review_count INTEGER NOT NULL DEFAULT 0,
            last_reviewed TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS spiritual_gifts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL UNIQUE,
            scores_json TEXT NOT NULL DEFAULT '{}',
            top_gifts TEXT DEFAULT '',
            serving_interests TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            updated_at TEXT NOT NULL
        );
        """
    )

    conn.commit()
    migrate_db(conn, slug)
    seed_if_empty(conn, slug)
    conn.close()


def migrate_db(conn, slug="west"):
    cur = conn.cursor()
    cols = [r[1] for r in cur.execute("PRAGMA table_info(users)").fetchall()]
    if "roles" not in cols:
        cur.execute("ALTER TABLE users ADD COLUMN roles TEXT NOT NULL DEFAULT ''")
        cur.execute("UPDATE users SET roles = role WHERE roles = ''")
        cur.execute("UPDATE users SET roles = 'pastor,leader', title = 'Senior Pastor • Church Leadership' WHERE role = 'pastor'")
        conn.commit()
    if "position" not in cols:
        cur.execute("ALTER TABLE users ADD COLUMN position TEXT DEFAULT ''")
        cur.execute("UPDATE users SET position = 'Pastor' WHERE role = 'pastor' AND position = ''")
        cur.execute("UPDATE users SET position = 'Elder' WHERE role = 'elder' AND position = ''")
        cur.execute("UPDATE users SET position = 'Secretary' WHERE role = 'leader' AND position = ''")
        conn.commit()
    # Upgrade users CHECK constraint to support 'elder' role cleanly without losing data
    table_sql = cur.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").fetchone()
    if table_sql and "'elder'" not in (table_sql[0] or ""):
        cur.execute("PRAGMA foreign_keys = OFF")
        cur.executescript(
            """
            CREATE TABLE users_new (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('public', 'member', 'leader', 'elder', 'pastor')),
                roles TEXT NOT NULL DEFAULT '',
                title TEXT DEFAULT '',
                email TEXT DEFAULT '',
                avatar_initials TEXT NOT NULL,
                pin TEXT DEFAULT ''
            );
            INSERT INTO users_new (id, name, role, roles, title, email, avatar_initials, pin)
                SELECT id, name, role, roles, title, email, avatar_initials, pin FROM users;
            DROP TABLE users;
            ALTER TABLE users_new RENAME TO users;
            """
        )
        cur.execute("PRAGMA foreign_keys = ON")
        conn.commit()

    inv_cols = [r[1] for r in cur.execute("PRAGMA table_info(bible_inventory)").fetchall()]
    if "module_key" not in inv_cols:
        cur.execute("ALTER TABLE bible_inventory ADD COLUMN module_key TEXT NOT NULL DEFAULT ''")
        cur.execute("UPDATE bible_inventory SET module_key = track || ':' || sort_order WHERE module_key = ''")
        conn.commit()
    ann_cols = [r[1] for r in cur.execute("PRAGMA table_info(announcements)").fetchall()]
    if "image_path" not in ann_cols:
        cur.execute("ALTER TABLE announcements ADD COLUMN image_path TEXT DEFAULT ''")
        conn.commit()
    dec_cols = [r[1] for r in cur.execute("PRAGMA table_info(leadership_decisions)").fetchall()]
    if "due_date" not in dec_cols:
        cur.execute("ALTER TABLE leadership_decisions ADD COLUMN due_date TEXT DEFAULT ''")
        conn.commit()
    if "priority" not in dec_cols:
        cur.execute("ALTER TABLE leadership_decisions ADD COLUMN priority TEXT NOT NULL DEFAULT 'Normal'")
        conn.commit()
    # Seed new feature tables and congregation Elder if empty on an already-existing DB
    if cur.execute("SELECT COUNT(*) FROM users").fetchone()[0] > 0:
        seed_elder_if_missing(conn, slug)
        seed_new_tables_if_empty(conn, slug)


def seed_elder_if_missing(conn, slug="west"):
    cur = conn.cursor()
    if cur.execute("SELECT COUNT(*) FROM users WHERE role = 'elder'").fetchone()[0] > 0:
        return
    elders = {
        "west": ("Elder Samuel Osei", "West Head Elder", "samuel.osei@gatewayadventist.org", "SO"),
        "city": ("Elder Marcus Reed", "City Head Elder", "marcus.reed@gatewayadventist.org", "MR"),
        "east": ("Elder Robert Alvarez", "East Head Elder", "robert.a@gatewayadventist.org", "RA"),
        "lighthouse": ("Elder Jonathan Wu", "Lighthouse Head Elder", "jon.wu@gatewayadventist.org", "JW"),
    }
    name, title, email, initials = elders.get(slug, elders["west"])
    cur.execute(
        "INSERT INTO users (name, role, roles, title, email, avatar_initials, pin) VALUES (?, 'elder', 'elder,leader', ?, ?, ?, '4444')",
        (name, title, email, initials),
    )
    eid = cur.lastrowid
    conn.commit()
    ensure_user_curriculum(conn, eid)


def seed_new_tables_if_empty(conn, slug="west"):
    cur = conn.cursor()
    cong_full = CONGREGATIONS[slug]["full_name"]
    now = "2026-12-08T09:00:00"

    if cur.execute("SELECT COUNT(*) FROM sabbath_bulletins").fetchone()[0] == 0:
        worship_times = {
            "west": ("09:30", "11:00"),
            "city": ("09:45", "10:30"),
            "east": ("09:30", "11:00"),
            "lighthouse": ("10:00", "11:15"),
        }
        ss_t, dw_t = worship_times.get(slug, ("09:30", "11:00"))
        sermon_titles = {
            "west": ("At the Table of Grace", "Luke 22:14-20"),
            "city": ("Unshakable Peace in a Restless City", "Philippians 4:4-7"),
            "east": ("Walking Together Across Generations", "Deuteronomy 6:4-9"),
            "lighthouse": ("A Light on a Hill", "Matthew 5:14-16"),
        }
        s_title, s_ref = sermon_titles.get(slug, ("Grace Upon Grace", "John 1:16"))
        cur.execute(
            """
            INSERT INTO sabbath_bulletins
            (sabbath_date, friday_sunset, sabbath_sunset, sabbath_school_time, worship_time, speaker, sermon_title, scripture_reading, opening_hymn, closing_hymn, order_of_worship, sermon_link, updated_by, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "2026-12-12",
                "19:54",
                "19:55",
                ss_t,
                dw_t,
                "Pastor Chris Guo",
                s_title,
                s_ref,
                "#100 Great Is Thy Faithfulness",
                "#181 Does Jesus Care?",
                f"• {ss_t} — Sabbath School & Bible Study Classes\n• {dw_t} — Prelude & Welcome ({cong_full})\n• Opening Hymn & Invocation\n• Children's Story & Lamb's Offering\n• Congregational Prayer & Special Music\n• Scripture Reading ({s_ref})\n• Sermon: \"{s_title}\" — Pastor Chris Guo\n• Closing Hymn & Benediction\n• Fellowship Lunch in Courtyard / Hall",
                "https://www.youtube.com/@GatewayAdventistCenter",
                "Pastor Chris Guo",
                now,
            ),
        )

    if cur.execute("SELECT COUNT(*) FROM sermons").fetchone()[0] == 0:
        cur.executemany(
            "INSERT INTO sermons (sermon_date, title, speaker, scripture, series, media_url, summary, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [
                ("2026-12-05", f"Anchored in Hope ({cong_full})", "Pastor Chris Guo", "Hebrews 6:19", "Advent Hope Series", "https://www.youtube.com/@GatewayAdventistCenter", "Exploring how Jesus our High Priest anchors the soul through uncertain seasons.", "Pastor Chris Guo", now),
                ("2026-11-28", "Hearts of Gratitude", "Pastor Chris Guo", "Psalm 100:1-5", "Thanksgiving Sabbath", "https://www.youtube.com/@GatewayAdventistCenter", "Practicing daily thanksgiving as spiritual warfare against anxiety.", "Pastor Chris Guo", now),
                ("2026-11-21", "The Gift of Sabbath Rest", "Pastor Chris Guo", "Mark 2:27-28", "Sanctuary in Time", "https://www.youtube.com/@GatewayAdventistCenter", "Discovering the joy, healing, and rhythm of God's seventh-day rest.", "Pastor Chris Guo", now),
            ],
        )

    if cur.execute("SELECT COUNT(*) FROM duty_rosters").fetchone()[0] == 0:
        rosters = {
            "west": [
                ("2026-12-12", "Pastor Chris Guo", "Elder Samuel Osei", "Rachel Lin", "Hannah Morales", "Caleb Wu", "Mateo Morales & Team", "Grace Tan", "Tan & Lin Families", "Communion Sabbath — prepare emblems at 10:15 AM"),
                ("2026-12-19", "Pastor Chris Guo", "David Tan", "Choir Ensemble", "Rachel Lin", "Caleb Wu", "Mateo Morales & Team", "Hannah Morales", "Choir Hospitality Team", "Christmas Cantata & Candlelight Carols"),
            ],
            "city": [
                ("2026-12-12", "Pastor Chris Guo", "Elder Marcus Reed", "Chloe Park", "Acoustic Team", "Daniel Lim", "Ethan Brooks", "Maya Brooks", "City Lunch Team", "University finals prayer segment"),
                ("2026-12-19", "Elder Marcus Reed", "Daniel Lim", "Chloe Park", "Acoustic Team", "Lucas Silva", "Ethan Brooks", "Chloe Park", "Brooks Household", "CBD Street Care follows at 4:00 PM"),
            ],
            "east": [
                ("2026-12-12", "Pastor Chris Guo", "Peter Sharma", "Grace Nguyen", "East Worship Team", "Arjun Nair", "East Deacons", "Priya Nair", "Pathfinder Parents", "Pathfinder Investiture Sabbath"),
                ("2026-12-19", "Pastor Chris Guo", "Elder Robert Alvarez", "East Choir", "East Worship Team", "Arjun Nair", "East Deacons", "Grace Nguyen", "Sharma & Nair Families", "Multicultural Christmas Cantata"),
            ],
            "lighthouse": [
                ("2026-12-12", "Pastor Chris Guo", "Kevin Lau", "Esther Huang", "Lighthouse Band", "Kevin Lau", "Dr. Jonathan Wu", "Esther Huang", "Discovery Café Team", "Discovery Bible Café starts 10:00 AM"),
                ("2026-12-19", "Pastor Chris Guo", "Dr. Jonathan Wu", "Lighthouse Band", "Esther Huang", "Kevin Lau", "Welcome Team", "Lily Ho", "Lighthouse Outreach Team", "Candlelight Carols & Dinner at 6:30 PM"),
            ],
        }
        for r in rosters.get(slug, rosters["west"]):
            cur.execute(
                """
                INSERT INTO duty_rosters
                (sabbath_date, speaker, elder_host, song_leader, pianist, av_tech, deacons, childrens_story, hospitality, notes, updated_by, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pastor Chris Guo', ?)
                """,
                r + (now,),
            )

    if cur.execute("SELECT COUNT(*) FROM discipleship_studies").fetchone()[0] == 0:
        sample_friend = {
            "west": ("Elena Kowalski", "Lesson 4: Cross & Grace", "Tuesdays 7:00 PM at Cedar Café", "Asked great questions about forgiveness and assurance.", "Pray for her job interviews and peace."),
            "city": ("Aisha Rahman", "Lesson 3: Who Is God?", "Thursdays 5:30 PM near Campus", "Very open to Gospel of John readings.", "Pray for calm during university exams."),
            "east": ("Mei-Ling Zhou", "Lesson 4: Assurance of Grace", "Sundays 3:00 PM at Home", "Loves how Scripture connects with family life.", "Pray for her husband to visit Sabbath worship."),
            "lighthouse": ("Wei Zhang", "Lesson 7: Hope Beyond the Grave", "Fridays 7:30 PM at Lighthouse Café", "Preparing for early 2027 baptism with Pastor Chris.", "Pray for strength and family encouragement."),
        }
        fn, cl, sched, qn, pf = sample_friend.get(slug, sample_friend["west"])
        cur.executemany(
            "INSERT INTO discipleship_studies (user_id, friend_name, current_lesson, meeting_schedule, questions_notes, prayer_focus, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            [
                (2, fn, cl, sched, qn, pf, "Active", now),
                (4, fn, cl, sched, qn, pf, "Baptism Prep" if slug == "lighthouse" else "Active", now),
            ],
        )

    # Enrich with additional leader/elder Bible study pairs if fewer than 3 exist (for Personal Ministry List)
    if cur.execute("SELECT COUNT(*) FROM discipleship_studies").fetchone()[0] < 3:
        elder_row = cur.execute("SELECT id FROM users WHERE role = 'elder' ORDER BY id LIMIT 1").fetchone()
        leader_row = cur.execute("SELECT id FROM users WHERE role = 'leader' ORDER BY id LIMIT 1").fetchone()
        extra_studies = {
            "west": [
                (leader_row[0] if leader_row else 3, "Daniela Cruz", "Lesson 6 of 10: Second Coming & Hope", "Thursdays 7:30 PM on Zoom", "Very excited about Sabbath rest and asked about joining the Care Group.", "Pray for courage to share her new faith with family.", "Active"),
                (elder_row[0] if elder_row else 4, "Noah & Maya Kim", "Lesson 9 of 10: Baptism & Discipleship", "Saturdays 3:00 PM at Church Lounge", "Completed doctrinal overview; ready for Baptismal Vow review.", "Pray for joyful baptismal Sabbath celebration.", "Baptism Prep"),
            ],
            "city": [
                (leader_row[0] if leader_row else 3, "Marcus & Zoe Chen", "Lesson 2 of 10: Who Is God?", "Wednesdays 6:00 PM at CBD Café", "Recently moved to CBD; loving Gospel of John discussions.", "Pray for warm friendships in the City congregation.", "Active"),
                (elder_row[0] if elder_row else 4, "Liam O'Reilly", "Lesson 8 of 10: The Sabbath Gift", "Sundays 4:00 PM at Pyrmont", "Exploring Sabbath-keeping around hospitality shift schedule.", "Pray for favorable work roster changes.", "Baptism Prep"),
            ],
            "east": [
                (leader_row[0] if leader_row else 3, "Jordan & Tessa Cole", "Lesson 3 of 10: Why Is There Suffering?", "Fridays 7:00 PM at Home", "Tessa asked thoughtful questions about hope and healing.", "Pray for their family's transition to Eastside.", "Active"),
                (elder_row[0] if elder_row else 4, "Mei-Ling Zhou", "Lesson 8 of 10: The Sabbath Gift", "Sundays 3:00 PM at Home", "Daughter loves Adventurers; preparing heart for baptism.", "Pray for unity and peace in her household.", "Baptism Prep"),
            ],
            "lighthouse": [
                (leader_row[0] if leader_row else 3, "Jason & Lily Ho", "Lesson 8 of 10: The Sabbath Gift", "Fridays 7:00 PM at Ho Home", "Studying alongside Wei Zhang; both eager for Dec baptism.", "Pray for their parents to attend Christmas Carols.", "Baptism Prep"),
                (elder_row[0] if elder_row else 4, "Grace O'Connor", "Lesson 1 of 10: Can We Trust the Bible?", "Saturdays 10:00 AM at Discovery Café", "Invited by Esther; curious and warm.", "Pray for openness to Jesus' love.", "Active"),
            ],
        }
        for uid, fn, cl, sched, qn, pf, st in extra_studies.get(slug, extra_studies["west"]):
            exists = cur.execute(
                "SELECT 1 FROM discipleship_studies WHERE user_id = ? AND LOWER(friend_name) = LOWER(?)",
                (uid, fn),
            ).fetchone()
            if not exists:
                cur.execute(
                    "INSERT INTO discipleship_studies (user_id, friend_name, current_lesson, meeting_schedule, questions_notes, prayer_focus, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    (uid, fn, cl, sched, qn, pf, st, now),
                )

    if cur.execute("SELECT COUNT(*) FROM congregation_info").fetchone()[0] == 0:
        info_map = {
            "west": (
                "120 Westgate Rd, Western Suburbs, VIC",
                "https://maps.google.com/?q=Gateway+Adventist+Center+West",
                "Sabbath School 9:30 AM • Divine Worship 11:00 AM",
                "Cradle Roll, Kindergarten, Primary & Juniors classes run every Sabbath at 9:30 AM.",
                "Free on-site church carpark + accessible drop-off at main courtyard entry.",
                "Come as you are! Stay after Divine Worship for warm fellowship lunch in our courtyard.",
                "https://egiving.org.au",
            ),
            "city": (
                "Level 3, 240 Central Hub, Melbourne CBD",
                "https://maps.google.com/?q=Melbourne+CBD",
                "Sabbath School 9:45 AM • Worship 10:30 AM • City Lunch 12:30 PM",
                "Friendly children's corner and family quiet room available during service.",
                "2 min walk from Central Station & tram stop; weekend flat-rate parking next door.",
                "Whether you're a uni student, young professional, or visiting the city, you're home here.",
                "https://egiving.org.au",
            ),
            "east": (
                "85 Eastview Blvd, Eastern Suburbs, VIC",
                "https://maps.google.com/?q=Gateway+Adventist+Center+East",
                "Sabbath School 9:30 AM • Family Worship 11:00 AM",
                "Full Adventurers, Pathfinders & age-graded Sabbath School classrooms.",
                "Spacious family parking off Magnolia Ave + pram-friendly ramp access.",
                "A warm multicultural church family celebrating faith across every generation.",
                "https://egiving.org.au",
            ),
            "lighthouse": (
                "48 Beacon Harbour Dr, Bayside, VIC",
                "https://maps.google.com/?q=Gateway+Lighthouse+Adventist",
                "Discovery Bible Café 10:00 AM • Worship 11:15 AM • Hot Lunch 12:45 PM",
                "Interactive bilingual children's Bible stories and crafts every Sabbath morning.",
                "Free harbour-side parking directly outside Lighthouse Hall.",
                "A welcoming, seeker-friendly space to explore Scripture, ask honest questions, and find hope.",
                "https://egiving.org.au",
            ),
        }
        row_info = info_map.get(slug, info_map["west"])
        cur.execute(
            """
            INSERT INTO congregation_info (id, address, map_url, service_times, kids_info, parking_info, welcome_note, egiving_url, updated_by, updated_at)
            VALUES (1, ?, ?, ?, ?, ?, ?, ?, 'Pastor Chris Guo', ?)
            """,
            row_info + (now,),
        )

    if cur.execute("SELECT COUNT(*) FROM ministries").fetchone()[0] == 0:
        min_map = {
            "west": [
                ("Pathfinders & Adventurers Club", "Youth & Kids", "1st & 3rd Saturdays • 2:30 PM", "West Youth Hall", "Caleb Wu", "Outdoor skills, honors, camping, leadership, and Christ-centered friendship for ages 4–15."),
                ("Wednesday Prayer & Daniel Circle", "Prayer & Study", "Wednesdays • 7:00 PM", "West Chapel & Online", "Elder Samuel Osei", "30 minutes of united intercession followed by verse-by-verse Bible study."),
                ("Community Care Pantry", "Outreach", "Monthly Sundays • 9:30 AM", "West Fellowship Hall", "David Tan", "Packing and delivering fresh fruit, vegetables, and essentials to neighboring families."),
                ("Music & Sanctuary Choir", "Worship", "Sabbath Afternoons • 2:00 PM", "West Main Sanctuary", "Rachel Lin", "Using vocal and instrumental gifts to uplift Sabbath worship and seasonal cantatas."),
            ],
            "city": [
                ("Friday Night Vespers & Supper Club", "Young Adults", "Fridays • 6:30 PM", "CBD Hub Terrace", "Chloe Park", "Acoustic worship, honest conversation, and warm home-cooked supper welcoming the Sabbath."),
                ("Campus Bible Discovery Group", "Bible Study", "Thursdays • 5:30 PM", "Uni Lounge / CBD Café", "Daniel Lim", "Small-group discussions exploring the Gospels, faith, and big life questions."),
                ("CBD Street Care Outreach", "Outreach", "3rd Saturdays • 4:00 PM", "City Central Plaza", "Ethan & Maya Brooks", "Practical compassion sharing hot meals, care packs, and warm conversation downtown."),
            ],
            "east": [
                ("Eastside Pathfinders & Adventurers", "Youth & Kids", "Bi-weekly Saturdays • 2:30 PM", "East Lawn & Hall", "Priya & Arjun Nair", "Fun adventure clubs helping kids grow in faith, nature skills, and service."),
                ("Multicultural Choir & Worship", "Worship", "Thursdays • 7:00 PM", "East Sanctuary", "Peter Sharma", "Celebrating praise across languages and musical traditions."),
                ("Seniors Fellowship & Care", "Fellowship", "1st & 3rd Tuesdays • 10:00 AM", "East Hall", "Elder Robert Alvarez", "Morning tea, hymns, devotionals, and practical care for our older members."),
            ],
            "lighthouse": [
                ("Discovery Bible Café", "Bible Study", "Sabbaths • 10:00 AM", "Lighthouse Café Hall", "Kevin Lau", "Relaxed table-group Scripture reading designed for both longtime believers and first-time seekers."),
                ("Bilingual Prayer Line (EN / 中文)", "Prayer & Study", "Tuesdays • 8:00 PM", "Lighthouse & Zoom", "Pastor Chris Guo", "United Mandarin & English prayer lifting up our families, seekers, and community."),
                ("Wholistic Health Seminars", "Health & Outreach", "Monthly Sundays • 2:00 PM", "Lighthouse Hall", "Dr. Jonathan Wu", "Plant-forward cooking demos, stress resilience, and NEWSTART lifestyle workshops."),
            ],
        }
        for m in min_map.get(slug, min_map["west"]):
            cur.execute(
                "INSERT INTO ministries (name, category, schedule, location, leader_name, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                m + (now,),
            )

    if cur.execute("SELECT COUNT(*) FROM event_rsvps").fetchone()[0] == 0:
        first_ev = cur.execute("SELECT id FROM events ORDER BY event_date ASC LIMIT 1").fetchone()
        potluck_ev = cur.execute("SELECT id FROM events WHERE category IN ('Fellowship', 'Outreach', 'Sabbath') ORDER BY event_date ASC LIMIT 1").fetchone()
        if potluck_ev:
            cur.executemany(
                "INSERT INTO event_rsvps (event_id, name, email, guests_count, note, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                [
                    (potluck_ev[0], "Pastor Chris Guo", "chrisguo@adventist.org.au", 2, "Looking forward to welcoming everyone!", now),
                    (potluck_ev[0], "Church Hospitality Team", "", 3, "Bringing fresh fruit & warm bread", now),
                ],
            )
        elif first_ev:
            cur.execute(
                "INSERT INTO event_rsvps (event_id, name, email, guests_count, note, created_at) VALUES (?, 'Pastor Chris Guo', 'chrisguo@adventist.org.au', 1, 'See you there!', ?)",
                (first_ev[0], now),
            )

    if cur.execute("SELECT COUNT(*) FROM prayer_encouragements").fetchone()[0] == 0:
        first_p = cur.execute("SELECT id FROM public_prayers ORDER BY id ASC LIMIT 1").fetchone()
        if first_p:
            cur.execute(
                "INSERT INTO prayer_encouragements (prayer_id, author_name, verse_ref, message, created_at) VALUES (?, 'Pastor Chris Guo', 'Isaiah 41:10', 'Holding this request before the Lord with you today — He is right beside you.', ?)",
                (first_p[0], now),
            )

    if cur.execute("SELECT COUNT(*) FROM team_members").fetchone()[0] == 0:
        team_map = {
            "west": [
                ("Pastor Chris Guo", "Senior Pastor", "Passionate about Christ-centered Scripture study, discipleship, and welcoming every family into God's grace.", "", "chrisguo@adventist.org.au", 1),
                ("Elder Samuel Osei", "Head Elder • West", "Leads our Wednesday Prayer Circle and pastoral visitation alongside Pastor Chris.", "", "samuel.osei@gatewayadventist.org", 2),
                ("David Tan", "Church Secretary & Outreach Lead", "Coordinates Gateway West hospitality, community pantry drives, and member care.", "", "david.tan@gatewayadventist.org", 3),
            ],
            "city": [
                ("Pastor Chris Guo", "Senior Pastor", "Serving all four Gateway congregations with Scripture teaching, mentoring, and pastoral care.", "", "chrisguo@adventist.org.au", 1),
                ("Elder Marcus Reed", "Head Elder • City", "Mentors young professionals and university students across Gateway City.", "", "marcus.reed@gatewayadventist.org", 2),
                ("Daniel Lim", "City Secretary & Small Groups", "Helps newcomers plug into City campus small groups and Friday Vespers.", "", "daniel.lim@gatewayadventist.org", 3),
            ],
            "east": [
                ("Pastor Chris Guo", "Senior Pastor", "Walking alongside families across Gateway Adventist Center in worship and biblical growth.", "", "chrisguo@adventist.org.au", 1),
                ("Elder Robert Alvarez", "Head Elder • East", "Beloved elder serving Eastside families and seniors for over 30 years.", "", "robert.a@gatewayadventist.org", 2),
                ("Peter Sharma", "East Secretary & Choir Director", "Coordinates Sabbath worship music, church administration, and newcomer welcome.", "", "peter.sharma@gatewayadventist.org", 3),
            ],
            "lighthouse": [
                ("Pastor Chris Guo", "Senior Pastor", "Dedicated to bilingual discipleship, seeker Bible discovery, and warm community outreach.", "", "chrisguo@adventist.org.au", 1),
                ("Elder Jonathan Wu", "Head Elder & Health Lead", "Leads wholistic health seminars and Bible study groups at Gateway Lighthouse.", "", "jon.wu@gatewayadventist.org", 2),
                ("Kevin Lau", "Lighthouse Secretary & Discovery Café", "Welcomes first-time guests every Sabbath morning at Lighthouse Discovery Café.", "", "kevin.lau@gatewayadventist.org", 3),
            ],
        }
        for tm in team_map.get(slug, team_map["west"]):
            cur.execute(
                "INSERT INTO team_members (name, role_title, bio, photo_path, email, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                tm + (now,),
            )

    # Backfill due dates & priorities on seeded decisions if blank
    blank_decs = cur.execute("SELECT id, status FROM leadership_decisions WHERE due_date = '' OR due_date IS NULL ORDER BY id").fetchall()
    if blank_decs:
        sample_dues = [("2026-12-05", "High"), ("2026-12-18", "Normal"), ("2027-01-10", "Normal")]
        for idx, row in enumerate(blank_decs):
            due_d, prio = sample_dues[idx % len(sample_dues)]
            cur.execute("UPDATE leadership_decisions SET due_date = ?, priority = ? WHERE id = ?", (due_d, prio, row[0]))

    # Seed Connect Cards inbox for Leadership follow-up
    if cur.execute("SELECT COUNT(*) FROM connect_cards").fetchone()[0] == 0:
        connect_map = {
            "west": [
                ("Olivia & Sam Bennett", "olivia.b@example.com", "0412 889 201", "Plan a Visit, Children & Youth, Fellowship Lunch", 0, "Visiting with our two kids (ages 7 & 10) this Sabbath—looking forward to meeting everyone!", "New", "David Tan", ""),
                ("Daniela Cruz", "daniela.c@example.com", "0421 554 112", "Bible Study, Young Adults", 1, "Watched Pastor Chris' sermon online and would love to join a friendly Bible discovery group.", "Welcomed", "Elder Samuel Osei", "Sent welcome SMS; invited to Sabbath lunch."),
            ],
            "city": [
                ("Marcus & Zoe Chen", "zoe.chen@example.com", "0415 223 891", "Young Professionals, Bible Study", 1, "Recently moved to the CBD and looking for a welcoming Sabbath home.", "New", "Daniel Lim", ""),
                ("Liam O'Reilly", "liam.or@example.com", "0409 331 744", "CBD Street Care, Music Ministry", 0, "Would love to volunteer with the Saturday afternoon street care team.", "Welcomed", "Chloe Park", "Added to Street Care WhatsApp group."),
            ],
            "east": [
                ("Priya & Dev Patel", "dev.patel@example.com", "0433 612 908", "Pathfinders, Family Ministry", 0, "Heard great things about Gateway East Pathfinders for our 11-year-old.", "New", "Peter Sharma", ""),
                ("Tessa Cole", "tessa.c@example.com", "0431 220 399", "Bible Study, Women's Ministry", 1, "Enjoyed our first two visits and would like to start a Bible study.", "Welcomed", "Hannah Brooks", "Scheduled coffee chat after Sabbath lunch."),
            ],
            "lighthouse": [
                ("Grace O'Connor", "grace.oc@example.com", "0441 330 406", "Christmas Carols, Discovery Café", 0, "Invited by Esther for the Dec 19 Candlelight Carols!", "New", "Esther Huang", ""),
                ("Jason & Lily Ho", "jason.ho@example.com", "0441 330 405", "Bible Study, Health Ministry", 1, "Loved the Health Seminar—excited to keep studying the Bible together.", "Connected", "Kevin Lau", "Active in Discovery Café & Baptismal Class."),
            ],
        }
        for cc in connect_map.get(slug, connect_map["west"]):
            cur.execute(
                """
                INSERT INTO connect_cards
                (person_id, full_name, email, phone, interests, want_bible_study, message, status, assigned_to, follow_up_notes, created_at, updated_at)
                VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                cc + (now, now),
            )

    # Seed Church Clerk Membership Transfers & Readings
    if cur.execute("SELECT COUNT(*) FROM membership_transfers").fetchone()[0] == 0:
        transfer_map = {
            "west": [
                ("Caleb & Grace Lim", "Transfer In", "Wahroonga Adventist Church", "2026-12-05", "2026-12-12", "First Reading", "Letter of recommendation received from Wahroonga clerk; 2nd reading scheduled for Dec 12.", "David Tan"),
                ("Noah & Maya Kim", "Baptism", "Gateway West Baptismal Class", "2026-11-14", "2026-11-21", "Voted & Completed", "Baptized by Pastor Chris Guo on Nov 21; certificates issued & recorded in ACMS.", "David Tan"),
            ],
            "city": [
                ("Hannah Park", "Transfer In", "Brisbane Central SDA", "2026-12-05", "2026-12-12", "First Reading", "Relocated to CBD for postgraduate studies; clerk letter verified.", "Daniel Lim"),
                ("Lucas Silva", "Profession of Faith", "Gateway City", "2026-11-07", "2026-11-14", "Voted & Completed", "Welcomed into Gateway City church family by unanimous vote.", "Daniel Lim"),
            ],
            "east": [
                ("Mei-Ling Zhou", "Baptism", "Gateway East Bible Study", "2026-12-12", "2026-12-19", "Requested", "Completing Lesson 4–10 Bible studies; tentative baptismal reading planned.", "Peter Sharma"),
                ("Samuel & Ruth Reyes", "Transfer Out", "Hornsby Adventist Church", "2026-11-14", "2026-11-21", "Voted & Completed", "Moved north for work; transfer letter sent with blessings.", "Peter Sharma"),
            ],
            "lighthouse": [
                ("Wei Zhang", "Baptism", "Gateway Lighthouse Discovery Café", "2026-12-12", "2026-12-19", "First Reading", "Completed baptismal class with Pastor Chris; 2nd reading & baptism Dec 19.", "Kevin Lau"),
                ("Dr. Jonathan Wu", "Transfer In", "Kellyville SDA Church", "2026-10-10", "2026-10-17", "Voted & Completed", "Transferred in to serve as Health Ministry & Elder at Lighthouse.", "Kevin Lau"),
            ],
        }
        for tr in transfer_map.get(slug, transfer_map["west"]):
            cur.execute(
                """
                INSERT INTO membership_transfers
                (member_name, transfer_type, other_church, first_reading_date, second_reading_date, status, clerk_notes, updated_by, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                tr + (now,),
            )

    # Seed Church Finances: Department Budgets & Monthly Offerings/Expenses
    if cur.execute("SELECT COUNT(*) FROM finance_budgets").fetchone()[0] == 0:
        budgets = [
            ("2026", "Local Church Budget", 48000.0, "General worship, utilities, insurance & core ministry reserve"),
            ("2026", "Sabbath School", 4500.0, "Quarterlies, children's supplies & study guides"),
            ("2026", "Youth & Pathfinders", 8500.0, "AY nights, Pathfinder camporees & youth scholarships"),
            ("2026", "Community Outreach", 9000.0, "Food hampers, health seminars, Christmas carols & evangelism"),
            ("2026", "Facilities & AV", 11000.0, "Sanctuary maintenance, sound desk, livestream & projector gear"),
            ("2026", "Hospitality & Potluck", 5200.0, "Weekly fellowship lunch supplies, kitchen & welcome gifts"),
        ]
        cur.executemany(
            "INSERT INTO finance_budgets (fiscal_year, department, annual_budget, notes, updated_at) VALUES (?, ?, ?, ?, ?)",
            [b + (now,) for b in budgets],
        )

    if cur.execute("SELECT COUNT(*) FROM finance_transactions").fetchone()[0] == 0:
        treasurer_names = {"west": "David Tan", "city": "Daniel Lim", "east": "Peter Sharma", "lighthouse": "Kevin Lau"}
        tr_by = treasurer_names.get(slug, "Church Treasurer")
        txs = [
            ("2026-11-14", "Offering", "Local Church Budget", f"{cong_full} Sabbath Loose Offering & eGiving", 3420.0, "EGIV-1114", tr_by),
            ("2026-11-21", "Offering", "Local Church Budget", f"{cong_full} Sabbath Local Budget Offering", 3890.0, "EGIV-1121", tr_by),
            ("2026-11-28", "Offering", "Community Outreach", "Thanksgiving Special Outreach Offering", 2150.0, "EGIV-1128", tr_by),
            ("2026-12-05", "Offering", "Local Church Budget", f"{cong_full} First Sabbath December Offering", 4180.0, "EGIV-1205", tr_by),
            ("2026-11-19", "Expense", "Sabbath School", "Q1 2027 Adult & Children Sabbath School Quarterlies", 640.0, "INV-8821", tr_by),
            ("2026-11-24", "Expense", "Community Outreach", "Fresh produce & hamper boxes for neighborhood outreach", 1285.0, "INV-8840", tr_by),
            ("2026-11-29", "Expense", "Youth & Pathfinders", "Youth Vespers sound gear & summer camp deposits", 1950.0, "INV-8855", tr_by),
            ("2026-12-02", "Expense", "Facilities & AV", "Sanctuary wireless microphone kit & hall cleaning", 2340.0, "INV-8872", tr_by),
            ("2026-12-06", "Expense", "Hospitality & Potluck", "December fellowship lunch & Christmas welcome packs", 780.0, "INV-8891", tr_by),
        ]
        cur.executemany(
            "INSERT INTO finance_transactions (tx_date, tx_type, department, description, amount, reference, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            [tx + (now,) for tx in txs],
        )

    # Seed Safe Church (AdSafe / WWCC / First Aid / Food Safety) Volunteer Clearances
    if cur.execute("SELECT COUNT(*) FROM volunteer_clearances").fetchone()[0] == 0:
        clearance_map = {
            "west": [
                ("Pastor Chris Guo", "Senior Pastor", "WWC1048291E", "2029-06-30", "Completed", "2026-03-12", "2028-04-15", "", "Conference Office", "Verified via AdSafe Portal"),
                ("Elder Samuel Osei", "Head Elder & Youth Mentor", "WWC2094418V", "2027-01-20", "Completed", "2025-11-10", "2027-08-01", "", "David Tan", "WWCC renewal reminder sent (expiring within 60 days)"),
                ("Grace Tan", "Children's Sabbath School Lead", "WWC3182044V", "2028-09-14", "Completed", "2026-02-18", "2027-05-10", "2027-09-01", "David Tan", "Full Children's Ministry & First Aid clearance"),
                ("Hannah Morales", "Pathfinders & Hospitality", "WWC4410922V", "2026-11-30", "Pending", "", "", "2026-12-28", "David Tan", "WWCC expired Nov 30 — renewal lodged; awaiting AdSafe refresher"),
            ],
            "city": [
                ("Pastor Chris Guo", "Senior Pastor", "WWC1048291E", "2029-06-30", "Completed", "2026-03-12", "2028-04-15", "", "Conference Office", "Verified via AdSafe Portal"),
                ("Elder Marcus Reed", "Head Elder", "WWC5120084V", "2028-05-22", "Completed", "2026-01-25", "", "", "Daniel Lim", "AdSafe Safe Places Training current"),
                ("Chloe Park", "Music & Youth Coordinator", "WWC6041192V", "2027-01-15", "Completed", "2025-09-14", "2027-10-01", "", "Daniel Lim", "WWCC expiring in Jan 2027"),
                ("Ethan Brooks", "CBD Street Care & Food Team", "WWC7018832V", "2028-03-10", "Expiring Soon", "2024-01-10", "", "2027-01-05", "Daniel Lim", "Food Safety & AdSafe 3-year refresher due soon"),
            ],
            "east": [
                ("Pastor Chris Guo", "Senior Pastor", "WWC1048291E", "2029-06-30", "Completed", "2026-03-12", "2028-04-15", "", "Conference Office", "Verified via AdSafe Portal"),
                ("Priya Nair", "Pathfinder Director", "WWC8193340V", "2028-11-30", "Completed", "2026-04-04", "2027-11-15", "2028-02-01", "Peter Sharma", "Camporee First Aid & WWCC verified"),
                ("Peter Sharma", "Church Secretary & Elder", "WWC8201145V", "2027-01-25", "Completed", "2026-02-11", "", "", "Pastor Chris Guo", "WWCC due for renewal next month"),
                ("Hannah Brooks", "Children's Ministry Teacher", "WWC8390012V", "2028-07-01", "Pending", "", "", "", "Peter Sharma", "Scheduled for next AdSafe online workshop"),
            ],
            "lighthouse": [
                ("Pastor Chris Guo", "Senior Pastor", "WWC1048291E", "2029-06-30", "Completed", "2026-03-12", "2028-04-15", "", "Conference Office", "Verified via AdSafe Portal"),
                ("Kevin Lau", "Elder & Outreach Lead", "WWC9102288V", "2028-08-20", "Completed", "2026-05-02", "2027-09-30", "", "Pastor Chris Guo", "Verified in AdSafe registry"),
                ("Esther Huang", "Hospitality & Welcome Lead", "WWC9241099V", "2027-01-18", "Completed", "2025-10-12", "", "2027-06-15", "Kevin Lau", "Food Safety Supervisor current; WWCC renewal soon"),
                ("Dr. Jonathan Wu", "Health Ministry & Elder", "WWC9380015V", "2029-02-28", "Completed", "2026-06-15", "2028-06-15", "", "Kevin Lau", "Medical & First Aid current"),
            ],
        }
        for cl in clearance_map.get(slug, clearance_map["west"]):
            cur.execute(
                """
                INSERT INTO volunteer_clearances
                (person_name, ministry_role, wwcc_number, wwcc_expiry, adsafe_status, adsafe_date, first_aid_expiry, food_safety_expiry, verified_by, notes, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                cl + (now,),
            )

    # Seed Official Church Officers Board (8 Gateway Leadership Positions)
    if cur.execute("SELECT COUNT(*) FROM church_officers").fetchone()[0] == 0:
        officers_map = {
            "west": [
                ("pastor", "Pastor", "Pastor Chris Guo", "chrisguo@adventist.org.au", "", "2026-2027", "Senior Pastor • Gateway Adventist Center", 1),
                ("elder", "Elder", "Elder Samuel Osei", "samuel.osei@gatewayadventist.org", "0411 220 101", "2026-2027", "Head Elder • Preaching & Flock Care", 2),
                ("secretary", "Secretary", "David Tan", "david.tan@gatewayadventist.org", "0411 220 102", "2026-2027", "Church Clerk, Directory, Minutes & AdSafe", 3),
                ("treasurer", "Treasurer", "Mateo Morales", "mateo.m@gatewayadventist.org", "0411 220 104", "2026-2027", "Local Budget, eGiving & Board Financial Reports", 4),
                ("sabbath_school", "Sabbath School Coordinator", "Grace Tan", "grace.tan@gatewayadventist.org", "0411 220 105", "2026-2027", "Adult & Children's Sabbath School Classes", 5),
                ("evangelism", "Evangelism Coordinator", "", "", "", "2026-2027", "Vacant — Nominating Committee seeking lead for 2027 outreach", 6),
                ("worship", "Worship Coordinator", "Rachel Lin", "rachel.lin@gatewayadventist.org", "0411 220 103", "2026-2027", "Sabbath Duty Roster, Music & Platform Flow", 7),
                ("caregroup", "Care Group Leader", "Hannah Morales", "hannah.m@gatewayadventist.org", "0411 220 106", "2026-2027", "Westside Family & Young Adults Care Group", 8),
                ("caregroup", "Care Group Leader", "Caleb Wu", "caleb.wu@gatewayadventist.org", "0411 220 107", "2026-2027", "Friday Evening Bible & Prayer Care Group", 8),
            ],
            "city": [
                ("pastor", "Pastor", "Pastor Chris Guo", "chrisguo@adventist.org.au", "", "2026-2027", "Senior Pastor • Gateway Adventist Center", 1),
                ("elder", "Elder", "Elder Marcus Reed", "marcus.reed@gatewayadventist.org", "0421 110 201", "2026-2027", "Head Elder • Gateway City", 2),
                ("secretary", "Secretary", "Daniel Lim", "daniel.lim@gatewayadventist.org", "0421 110 202", "2026-2027", "Church Secretary & Membership Clerk", 3),
                ("treasurer", "Treasurer", "Maya Brooks", "maya.b@gatewayadventist.org", "0421 110 203", "2026-2027", "City Congregation Treasurer", 4),
                ("sabbath_school", "Sabbath School Coordinator", "Ethan Brooks", "ethan.b@gatewayadventist.org", "0421 110 204", "2026-2027", "Young Professionals Sabbath School", 5),
                ("evangelism", "Evangelism Coordinator", "Lucas Silva", "lucas.s@gatewayadventist.org", "0421 110 205", "2026-2027", "CBD Street Care & Campus Outreach", 6),
                ("worship", "Worship Coordinator", "Chloe Park", "chloe.park@gatewayadventist.org", "0421 110 206", "2026-2027", "Acoustic Worship & Platform Roster", 7),
                ("caregroup", "Care Group Leader", "Daniel Lim", "daniel.lim@gatewayadventist.org", "0421 110 202", "2026-2027", "CBD Midweek Professionals Care Group", 8),
            ],
            "east": [
                ("pastor", "Pastor", "Pastor Chris Guo", "chrisguo@adventist.org.au", "", "2026-2027", "Senior Pastor • Gateway Adventist Center", 1),
                ("elder", "Elder", "Elder Robert Alvarez", "robert.a@gatewayadventist.org", "0431 220 303", "2026-2027", "Head Elder • Gateway East", 2),
                ("secretary", "Secretary", "Peter Sharma", "peter.sharma@gatewayadventist.org", "0431 220 301", "2026-2027", "East Secretary & Clerk", 3),
                ("treasurer", "Treasurer", "Arjun Nair", "arjun.nair@gatewayadventist.org", "0431 220 304", "2026-2027", "East Congregation Treasurer", 4),
                ("sabbath_school", "Sabbath School Coordinator", "Hannah Brooks", "hannah.b@gatewayadventist.org", "0431 220 302", "2026-2027", "Intergenerational & Kids Sabbath School", 5),
                ("evangelism", "Evangelism Coordinator", "Priya Nair", "priya.nair@gatewayadventist.org", "0431 220 304", "2026-2027", "Pathfinders & Community Evangelism", 6),
                ("worship", "Worship Coordinator", "", "", "", "2026-2027", "Vacant — Nominating Committee reviewing nominations", 7),
                ("caregroup", "Care Group Leader", "Hannah Brooks", "hannah.b@gatewayadventist.org", "0431 220 302", "2026-2027", "Eastside Family & Seekers Care Group", 8),
            ],
            "lighthouse": [
                ("pastor", "Pastor", "Pastor Chris Guo", "chrisguo@adventist.org.au", "", "2026-2027", "Senior Pastor • Gateway Adventist Center", 1),
                ("elder", "Elder", "Dr. Jonathan Wu", "jon.wu@gatewayadventist.org", "0441 330 403", "2026-2027", "Head Elder & Health Ministry", 2),
                ("secretary", "Secretary", "Kevin Lau", "kevin.lau@gatewayadventist.org", "0441 330 401", "2026-2027", "Lighthouse Secretary & Elder", 3),
                ("treasurer", "Treasurer", "", "", "", "2026-2027", "Vacant — Covered temporarily by Secretary", 4),
                ("sabbath_school", "Sabbath School Coordinator", "Esther Huang", "esther.h@gatewayadventist.org", "0441 330 402", "2026-2027", "Discovery Bible Café Coordinator", 5),
                ("evangelism", "Evangelism Coordinator", "Kevin Lau", "kevin.lau@gatewayadventist.org", "0441 330 401", "2026-2027", "Beacon Outreach & Christmas Carols", 6),
                ("worship", "Worship Coordinator", "Esther Huang", "esther.h@gatewayadventist.org", "0441 330 402", "2026-2027", "Bilingual Worship & Music Team", 7),
                ("caregroup", "Care Group Leader", "Dr. Jonathan Wu", "jon.wu@gatewayadventist.org", "0441 330 403", "2026-2027", "Harbor Mandarin & English Care Group", 8),
            ],
        }
        for off in officers_map.get(slug, officers_map["west"]):
            cur.execute(
                """
                INSERT INTO church_officers
                (position_key, position_label, person_name, email, phone, term_year, notes, sort_order, updated_by, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pastor Chris Guo', ?)
                """,
                off + (now,),
            )

    # Seed Care Groups & Check-In Logs (for Care Group Leaders)
    if cur.execute("SELECT COUNT(*) FROM care_groups").fetchone()[0] == 0:
        cg_map = {
            "west": [
                ("Westside Families Care Group", "Hannah Morales", "Mateo Morales", "Wednesdays 7:30 PM", "Morales Home (Parramatta)", "Gospel of John • Chapters 10–15", "Mateo & Hannah Morales, David & Grace Tan, Rachel Lin, Noah & Maya Kim", "2026-12-02", 11, "Praying for Grace's mother's recovery & welcoming two new visitor families.", "Active"),
                ("Young Adults & Seekers Care Group", "Caleb Wu", "Rachel Lin", "Fridays 7:00 PM", "Gateway West Youth Loft", "FAST Scripture Memory & Daniel", "Caleb Wu, Rachel Lin, Daniela Cruz, Samuel & Sarah Park", "2026-12-04", 9, "Great discussion on Daniel 2; Daniela asked about baptismal studies!", "Multiplying"),
            ],
            "city": [
                ("CBD Young Professionals Care Group", "Daniel Lim", "Chloe Park", "Thursdays 6:30 PM", "City Café Lounge & Zoom", "Sermon on the Mount", "Daniel Lim, Chloe Park, Ethan & Maya Brooks, Lucas Silva, Marcus & Zoe Chen", "2026-12-03", 10, "Praying for university finals and CBD Street Care outreach.", "Active"),
                ("Inner-City Prayer & Discovery Group", "Elder Marcus Reed", "Lucas Silva", "Tuesdays 7:30 PM", "Reed Apartment (Pyrmont)", "Steps to Christ", "Marcus Reed, Lucas Silva, Liam O'Reilly, Hannah Park", "2026-12-01", 7, "Warm fellowship meal and prayer for workplace witness.", "Active"),
            ],
            "east": [
                ("Eastside Family & Seekers Care Group", "Hannah Brooks", "Peter Sharma", "Wednesdays 7:00 PM", "Brooks Home (Castle Hill)", "10-Lesson Bible Discovery", "Hannah Brooks, Peter Sharma, Mei-Ling Zhou, Jordan & Tessa Cole", "2026-12-02", 9, "Mei-Ling shared how Sabbath rest brought peace to her family.", "Active"),
                ("Pathfinder Parents Fellowship Group", "Priya Nair", "Arjun Nair", "Alternate Fridays 7:00 PM", "Gateway East Fellowship Room", "Christ-Centered Parenting", "Priya & Arjun Nair, Robert Alvarez, Priya & Dev Patel", "2026-11-27", 12, "Prayed for Elder Robert's shoulder surgery recovery.", "Active"),
            ],
            "lighthouse": [
                ("Harbor Bilingual Care Group", "Dr. Jonathan Wu", "Esther Huang", "Tuesdays 7:30 PM", "Wu Residence & Zoom", "Hope Beyond the Grave (Lesson 7)", "Jonathan Wu, Esther Huang, Wei Zhang, Jason & Lily Ho", "2026-12-01", 10, "Wei and Jason both committed to join Pastor Chris's baptismal class!", "Multiplying"),
                ("Beacon Neighbors Discovery Table", "Kevin Lau", "Esther Huang", "Saturdays 10:00 AM", "Lighthouse Café Hall", "Gospel of Mark", "Kevin Lau, Esther Huang, Grace O'Connor", "2026-12-05", 8, "Inviting neighbors for Dec 19 Candlelight Carols.", "Active"),
            ],
        }
        for cg in cg_map.get(slug, cg_map["west"]):
            cur.execute(
                """
                INSERT INTO care_groups
                (name, leader_name, co_leader, schedule, location, study_topic, members_list, last_meeting_date, last_attendance, prayer_notes, status, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                cg + (now,),
            )
            gid = cur.lastrowid
            cur.execute(
                """
                INSERT INTO care_group_logs (group_id, meeting_date, attendance_count, topic, notes, logged_by, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (gid, cg[7], cg[8], cg[5], cg[9], cg[1], now),
            )

    # Seed Care Group Members (linking Personal Place <-> Leadership Place)
    if cur.execute("SELECT COUNT(*) FROM care_group_members").fetchone()[0] == 0:
        cg_rows = cur.execute("SELECT id, name, members_list FROM care_groups ORDER BY id ASC").fetchall()
        if cg_rows:
            users_rows = cur.execute("SELECT id, name, email, role FROM users WHERE role != 'public' ORDER BY id ASC").fetchall()
            user_by_name = {u[1].strip().lower(): (u[0], u[2] or "") for u in users_rows}
            seen_names = set()
            # First seed the congregation's active users cleanly across Care Groups
            for idx, u in enumerate(users_rows):
                gid = cg_rows[idx % len(cg_rows)][0]
                note = "Pastoral support" if u[3] in ("pastor", "elder") else ""
                cur.execute(
                    "INSERT INTO care_group_members (group_id, user_id, member_name, email, phone, note, joined_at) VALUES (?, ?, ?, ?, '', ?, ?)",
                    (gid, u[0], u[1], u[2] or "", note, now),
                )
                seen_names.add(u[1].strip().lower())
            # Also add the names listed in each Care Group's members_list without duplicating
            for gid, gname, mlist in cg_rows:
                for raw_name in (mlist or "").split(","):
                    mname = raw_name.strip()
                    if not mname or mname.lower() in seen_names:
                        continue
                    uid, uemail = user_by_name.get(mname.lower(), (None, ""))
                    cur.execute(
                        "INSERT INTO care_group_members (group_id, user_id, member_name, email, phone, note, joined_at) VALUES (?, ?, ?, ?, '', '', ?)",
                        (gid, uid, mname, uemail, now),
                    )
                    seen_names.add(mname.lower())

    # Seed Sabbath School Classes & Teacher Rotation
    if cur.execute("SELECT COUNT(*) FROM sabbath_school_classes").fetchone()[0] == 0:
        ss_map = {
            "west": [
                ("Adult Sanctuary Class (English)", "Adult", "Main Sanctuary Front", "Elder Samuel Osei", "David Tan", "Elder Samuel Osei", "Q4 2026: Themes in the Gospel of John", 18, "Discussion format with weekly mission spotlight"),
                ("Adult Mandarin / Bilingual Class", "Adult", "Fellowship Room B", "Grace Tan", "Pastor Chris Guo", "Grace Tan", "Q4 2026: 约翰福音主题研经", 14, "Mandarin & English study guides on table"),
                ("Young Adults & Seekers Table", "Young Adults", "Youth Loft", "Caleb Wu", "Rachel Lin", "Caleb Wu", "InVerse: Faith & Real Life", 11, "Coffee/tea welcome at 9:20 AM"),
                ("Youth & Juniors Class (Ages 10–15)", "Youth", "Room 3 Upstairs", "Hannah Morales", "Mateo Morales", "Hannah Morales", "Cornerstone Connections / PowerPoints", 9, "AdSafe & WWCC verified teachers"),
                ("Primary & Beginners (Ages 0–9)", "Primary", "Kids Garden Room", "Grace Tan", "Hannah Morales", "Grace Tan", "Alive in Jesus — Primary & Beginners", 10, "Parent sign-in sheet at door"),
            ],
            "city": [
                ("City Young Professionals Class", "Young Adults", "Main Hall Café", "Elder Marcus Reed", "Daniel Lim", "Elder Marcus Reed", "InVerse Quarterly", 16, "Interactive roundtable discussion"),
                ("Seekers & New Believers Class", "Adult", "Lounge Room A", "Lucas Silva", "Pastor Chris Guo", "Lucas Silva", "10-Lesson Bible Discovery", 8, "Open to first-time guests"),
                ("Kids & Family Corner", "Primary", "Kids Studio", "Maya Brooks", "Chloe Park", "Maya Brooks", "Alive in Jesus", 6, "Crafts & memory verse songs"),
            ],
            "east": [
                ("Adult Sanctuary Study", "Adult", "Main Chapel", "Elder Robert Alvarez", "Peter Sharma", "Peter Sharma", "Q4 2026: Gospel of John", 15, "Elder Robert resting post-op; Peter covering"),
                ("Pathfinders & Juniors", "Juniors", "Hall Room 2", "Priya Nair", "Arjun Nair", "Priya Nair", "PowerPoints", 12, "Followed by Pathfinder club prep"),
                ("Children's Primary & Kindy", "Primary", "Kids Wing", "Hannah Brooks", "Priya Nair", "Hannah Brooks", "Alive in Jesus", 9, "Music & Bible story craft"),
            ],
            "lighthouse": [
                ("Lighthouse Discovery Bible Café", "Adult", "Lighthouse Café Hall", "Kevin Lau", "Dr. Jonathan Wu", "Kevin Lau", "Bilingual Discovery Bible Study", 15, "Warm Mandarin & English small tables"),
                ("Baptismal & Seekers Class", "Young Adults", "Prayer Room", "Pastor Chris Guo", "Esther Huang", "Pastor Chris Guo", "Adventist Identity & 10-Lesson Study", 6, "Preparing Wei & Jason for Dec baptism"),
                ("Lighthouse Kids Class", "Primary", "Lantern Room", "Esther Huang", "Kevin Lau", "Esther Huang", "Alive in Jesus", 7, "Songs, stories & welcome snacks"),
            ],
        }
        for cls in ss_map.get(slug, ss_map["west"]):
            cur.execute(
                """
                INSERT INTO sabbath_school_classes
                (class_name, division, room, lead_teacher, backup_teacher, next_sabbath_teacher, quarterly_guide, avg_attendance, notes, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                cls + (now,),
            )

    # Seed Quarterly Sabbath School Enrollments (2026 Q4) linking Personal Place <-> Leadership Place
    if cur.execute("SELECT COUNT(*) FROM sabbath_school_enrollments").fetchone()[0] == 0:
        ss_rows = cur.execute("SELECT id, class_name FROM sabbath_school_classes ORDER BY id ASC").fetchall()
        if ss_rows:
            users_rows = cur.execute("SELECT id, name, email, role FROM users WHERE role != 'public' ORDER BY id ASC").fetchall()
            # Enroll seeded users across the classes cleanly
            for idx, u in enumerate(users_rows):
                target_cls = ss_rows[idx % len(ss_rows)]
                note = "Leading class discussion" if u[3] in ("pastor", "elder") else ("Need Mandarin study guide" if idx == 1 else "")
                cur.execute(
                    """
                    INSERT INTO sabbath_school_enrollments (class_id, quarter, user_id, member_name, email, note, updated_at)
                    VALUES (?, '2026 Q4', ?, ?, ?, ?, ?)
                    """,
                    (target_cls[0], u[0], u[1], u[2] or "", note, now),
                )
            # Also add a couple of directory members so classes look realistically populated
            extra_members = {
                "west": [
                    (0, "Mateo Morales", "mateo.m@gatewayadventist.org", ""),
                    (1, "Grace Tan", "grace.tan@gatewayadventist.org", "Bilingual quarterly"),
                    (2, "Caleb Wu", "caleb.wu@gatewayadventist.org", "Table host"),
                    (3, "Hannah Morales", "hannah.m@gatewayadventist.org", "Youth teacher"),
                ],
                "city": [
                    (0, "Chloe Park", "chloe.park@gatewayadventist.org", ""),
                    (1, "Lucas Silva", "lucas.s@gatewayadventist.org", "Helping seekers"),
                    (2, "Maya Brooks", "maya.b@gatewayadventist.org", "Kids helper"),
                ],
                "east": [
                    (0, "Peter Sharma", "peter.sharma@gatewayadventist.org", ""),
                    (1, "Priya Nair", "priya.nair@gatewayadventist.org", ""),
                    (2, "Mei-Ling Zhou", "meiling.z@example.com", "Joining with daughter"),
                ],
                "lighthouse": [
                    (0, "Dr. Jonathan Wu", "jon.wu@gatewayadventist.org", ""),
                    (1, "Wei Zhang", "wei.zhang@example.com", "Baptismal prep"),
                    (1, "Jason & Lily Ho", "jason.ho@example.com", "Baptismal prep"),
                ],
            }
            for cls_idx, mname, memail, mnote in extra_members.get(slug, []):
                if cls_idx < len(ss_rows):
                    # Avoid duplicating someone already enrolled from users
                    exists = cur.execute(
                        "SELECT 1 FROM sabbath_school_enrollments WHERE quarter='2026 Q4' AND LOWER(member_name)=LOWER(?)",
                        (mname,),
                    ).fetchone()
                    if not exists:
                        cur.execute(
                            """
                            INSERT INTO sabbath_school_enrollments (class_id, quarter, user_id, member_name, email, note, updated_at)
                            VALUES (?, '2026 Q4', NULL, ?, ?, ?, ?)
                            """,
                            (ss_rows[cls_idx][0], mname, memail, mnote, now),
                        )

    # Seed Annual Ministry & Evangelism Roadmap (Q1-Q4 2027)
    if cur.execute("SELECT COUNT(*) FROM ministry_roadmap").fetchone()[0] == 0:
        lead_by = {"west": "David Tan", "city": "Lucas Silva", "east": "Priya Nair", "lighthouse": "Kevin Lau"}.get(slug, "Pastor Chris Guo")
        roadmap_rows = [
            ("2027", "Q1", f"{cong_full} — NEWSTART Health & Wellness Community Expo", "Outreach", "2027-02-20", lead_by, 1200.0, "Approved", None, "Free health checks, plant-based cooking demo & Care Group signups."),
            ("2027", "Q2", "Autumn Week of Prayer & Communion Sabbath", "Prayer", "2027-05-15", "Pastor Chris Guo", 450.0, "Approved", None, "7 evenings of united prayer culminating in Communion & fellowship lunch."),
            ("2027", "Q3", "Prophecy & Hope 6-Night Bible Discovery Series", "Evangelism", "2027-08-14", "Pastor Chris Guo", 2400.0, "Planned", None, "Church-wide seeker reaping series with Care Group table hosts & kids program."),
            ("2027", "Q4", "Community Candlelight Carols & Year-End Baptismal Sabbath", "Fellowship", "2027-12-11", lead_by, 1800.0, "Planned", None, "Invite neighbors, choir cantata, festive courtyard dinner & baptism celebration."),
        ]
        cur.executemany(
            """
            INSERT INTO ministry_roadmap
            (plan_year, quarter, title, category, target_date, lead_coordinator, estimated_budget, status, published_event_id, notes, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [r + (now,) for r in roadmap_rows],
        )

    # Seed Room Bookings & Church Assets / Key Register
    if cur.execute("SELECT COUNT(*) FROM room_bookings").fetchone()[0] == 0:
        host_by = {"west": "Rachel Lin", "city": "Chloe Park", "east": "Hannah Brooks", "lighthouse": "Esther Huang"}.get(slug, "Worship Coordinator")
        bookings = [
            ("Main Sanctuary", "2026-12-12", "08:30", "13:00", "Sabbath School, Divine Worship & Communion", "Worship", host_by, "Sound check at 8:45 AM; communion table set by 10:15 AM."),
            ("Youth Loft / Hall", "2026-12-11", "18:00", "20:30", "Friday Vespers & Acoustic Worship Practice", "Youth & Young Adults", host_by, "Needs acoustic mixer & 2 vocal mics."),
            ("Fellowship Kitchen & Courtyard", "2026-12-12", "10:30", "15:00", "Sabbath Potluck Fellowship Lunch", "Hospitality", "Hospitality Team", "Turn warmers on at 10:45 AM; cleanup by 3:00 PM."),
        ]
        cur.executemany(
            """
            INSERT INTO room_bookings
            (room_name, booking_date, start_time, end_time, purpose, ministry, booked_by, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [b + (now,) for b in bookings],
        )

    if cur.execute("SELECT COUNT(*) FROM church_assets").fetchone()[0] == 0:
        sec_name = {"west": "David Tan", "city": "Daniel Lim", "east": "Peter Sharma", "lighthouse": "Kevin Lau"}.get(slug, "Secretary")
        elder_name = {"west": "Elder Samuel Osei", "city": "Elder Marcus Reed", "east": "Elder Robert Alvarez", "lighthouse": "Dr. Jonathan Wu"}.get(slug, "Head Elder")
        assets = [
            ("Main Building Master Key Set #1", "Keys", "Pastor Chris Guo", "With Senior Pastor", "Good", "Opens front doors, sanctuary, office & alarm panel."),
            ("Main Building Key Set #2 & Alarm Fob", "Keys", elder_name, "With Head Elder", "Good", "Backup Sabbath opening set."),
            ("Shure Wireless Microphone Kit (4-Ch)", "Audio / Visual", sec_name, "Sanctuary AV Desk Cabinet", "Checked Out", "Check AA rechargeable batteries every Friday evening."),
            ("Communion Trays, Foot-Washing Basins & Linens", "Communion & Worship", "Head Deaconess / Hospitality", "Sacristy Storage Cupboard", "Good", "Freshly laundered and ready for Dec 12 Communion."),
            ("Portable Epson Projector & HDMI Adapter Kit", "Audio / Visual", sec_name, "Youth Loft Storage", "Needs Attention", "Spare HDMI-to-USB-C dongle needed for guest speakers."),
        ]
        cur.executemany(
            """
            INSERT INTO church_assets
            (item_name, category, holder_name, location, condition, notes, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            [a + (now,) for a in assets],
        )

    # Seed Ask Pastors & Elders Interactive Q&A (Public Place <-> Personal Place)
    if cur.execute("SELECT COUNT(*) FROM qa_questions").fetchone()[0] == 0:
        member_row = cur.execute("SELECT id, name FROM users WHERE role = 'member' ORDER BY id LIMIT 1").fetchone()
        leader_row = cur.execute("SELECT id, name, position FROM users WHERE role = 'leader' ORDER BY id LIMIT 1").fetchone()
        elder_row = cur.execute("SELECT id, name FROM users WHERE role = 'elder' ORDER BY id LIMIT 1").fetchone()
        pastor_row = cur.execute("SELECT id, name FROM users WHERE role = 'pastor' ORDER BY id LIMIT 1").fetchone()

        m_id, m_name = (member_row[0], member_row[1]) if member_row else (None, "Church Member")
        l_id, l_name, l_pos = (leader_row[0], leader_row[1], leader_row[2] or "Secretary") if leader_row else (None, "Congregation Leader", "Secretary")
        e_id, e_name = (elder_row[0], elder_row[1]) if elder_row else (None, "Head Elder")
        p_id, p_name = (pastor_row[0], pastor_row[1]) if pastor_row else (None, "Pastor Chris Guo")

        # Q1: Answered by community + Pastor Chris Guo
        cur.execute(
            """
            INSERT INTO qa_questions (user_id, title, body, category, author_name, is_anonymous, status, upvotes, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 0, 'answered', 11, ?, ?)
            """,
            (
                m_id,
                "How can our family make Sabbath feel like a delight rather than a list of rules?",
                "Sometimes Friday evening feels rushed and we want our kids and friends to look forward to Sabbath as a joyful day with Jesus.",
                "Church & Sabbath",
                m_name,
                "2026-12-03T18:30:00",
                "2026-12-04T10:15:00",
            ),
        )
        q1_id = cur.lastrowid
        cur.executemany(
            """
            INSERT INTO qa_answers (question_id, user_id, author_name, author_role, author_position, body, scripture_ref, is_official, helpful_count, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    q1_id,
                    l_id,
                    l_name,
                    "leader",
                    l_pos,
                    "One small thing that transformed our home is starting Friday prep on Thursday night so Friday sunset opens with special warm bread, favorite songs, and a gratitude circle rather than last-minute chores!",
                    "Psalm 92:1-4",
                    0,
                    6,
                    "2026-12-03T20:10:00",
                ),
                (
                    q1_id,
                    p_id,
                    p_name,
                    "pastor",
                    "Pastor",
                    "Beautiful question! In Mark 2:27 Jesus reminds us 'The Sabbath was made for man, not man for the Sabbath.' Think of Sabbath as a weekly relational sanctuary: set aside special foods, nature walks, unhurried table fellowship, and serving someone lonely. When Sabbath is filled with God's presence and love, the boundaries protect our joy rather than restrict it.",
                    "Isaiah 58:13-14; Mark 2:27",
                    1,
                    14,
                    "2026-12-04T10:15:00",
                ),
            ],
        )

        # Q2: Seeker / Guest question answered by member + Head Elder
        cur.execute(
            """
            INSERT INTO qa_questions (user_id, title, body, category, author_name, is_anonymous, status, upvotes, created_at, updated_at)
            VALUES (NULL, ?, ?, ?, ?, 1, 'answered', 9, ?, ?)
            """,
            (
                "What does the Bible actually teach about what happens after we pass away?",
                "I grew up hearing many different ideas and recently visited Sabbath worship. Could someone share clear Bible verses on this?",
                "Bible & Doctrine",
                "Anonymous",
                "2026-12-05T14:20:00",
                "2026-12-06T09:05:00",
            ),
        )
        q2_id = cur.lastrowid
        cur.executemany(
            """
            INSERT INTO qa_answers (question_id, user_id, author_name, author_role, author_position, body, scripture_ref, is_official, helpful_count, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    q2_id,
                    m_id,
                    m_name,
                    "member",
                    "",
                    "The passage that brought me the deepest comfort is John 11:11-14 where Jesus compares death to a peaceful sleep until He returns to wake us up!",
                    "John 11:11-14",
                    0,
                    5,
                    "2026-12-05T16:40:00",
                ),
                (
                    q2_id,
                    e_id,
                    e_name,
                    "elder",
                    "Elder",
                    "Thank you for asking so openly! Across both Old and New Testaments, Scripture describes death as an unconscious, restful sleep (Ecclesiastes 9:5; Psalm 146:4) awaiting the joyous resurrection when Jesus returns in glory (1 Thessalonians 4:16-17). No one suffers in between—the very next conscious moment for believers is seeing Jesus face to face! Feel free to reach out if you'd love a relaxed coffee study on this.",
                    "Ecclesiastes 9:5; 1 Thessalonians 4:16-17",
                    1,
                    12,
                    "2026-12-06T09:05:00",
                ),
            ],
        )

        # Q3: Open question from member with a community attempt, awaiting Pastor/Elder
        cur.execute(
            """
            INSERT INTO qa_questions (user_id, title, body, category, author_name, is_anonymous, status, upvotes, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 0, 'open', 7, ?, ?)
            """,
            (
                m_id,
                "How do I build a consistent daily prayer rhythm when my work schedule changes every week?",
                "I start strong on Mondays, then shift work hits midweek and I feel discouraged. Would love practical ideas from pastors, elders, and church family!",
                "Faith & Daily Life",
                m_name,
                "2026-12-07T08:15:00",
                "2026-12-07T19:00:00",
            ),
        )
        q3_id = cur.lastrowid
        cur.execute(
            """
            INSERT INTO qa_answers (question_id, user_id, author_name, author_role, author_position, body, scripture_ref, is_official, helpful_count, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, 4, ?)
            """,
            (
                q3_id,
                l_id,
                l_name,
                "leader",
                l_pos,
                "I anchor prayer to moments instead of clock times—a 3-minute prayer right when I make morning tea, plus a short psalm during my commute. Grace over perfection!",
                "1 Thessalonians 5:17",
                "2026-12-07T19:00:00",
            ),
        )

        # Q4: Open guest question waiting for community & pastoral answers
        cur.execute(
            """
            INSERT INTO qa_questions (user_id, title, body, category, author_name, is_anonymous, status, upvotes, created_at, updated_at)
            VALUES (NULL, ?, ?, ?, ?, 0, 'open', 5, ?, ?)
            """,
            (
                f"Can I bring a friend who has never been to church before to {cong_full} Sabbath School & lunch?",
                "My coworker is curious about the Bible and loves meeting warm people. What should I tell them to expect?",
                "General",
                "Jordan (Community Guest)",
                "2026-12-08T07:45:00",
                "2026-12-08T07:45:00",
            ),
        )

    # Seed Personal Place 2.0: Sermon Notes, Gratitude Entries, Scripture Memory Deck & Duty Confirmation
    if cur.execute("SELECT COUNT(*) FROM sermon_notes").fetchone()[0] == 0:
        active_users = cur.execute("SELECT id, name FROM users WHERE role != 'public' ORDER BY id ASC").fetchall()
        for uid, _uname in active_users:
            cur.executemany(
                """
                INSERT INTO sermon_notes (user_id, sermon_date, sermon_title, speaker, scripture, notes, takeaway, action_step, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        uid,
                        "2026-12-05",
                        f"Anchored in Hope ({cong_full})",
                        "Pastor Chris Guo",
                        "Hebrews 6:19",
                        "Hope in Scripture is not wishful thinking — it is an anchor secured behind the veil in the heavenly sanctuary where Jesus intercedes for us right now.",
                        "My stability comes from who holds the anchor, not how calm the waves feel.",
                        "Read Hebrews 4:14-16 aloud before my busiest workday this week.",
                        "2026-12-05T12:15:00",
                        "2026-12-05T12:15:00",
                    ),
                    (
                        uid,
                        "2026-11-28",
                        "Hearts of Gratitude",
                        "Pastor Chris Guo",
                        "Psalm 100:1-5",
                        "Entering His gates with thanksgiving shifts our focus from scarcity to God's faithfulness across every generation.",
                        "Gratitude is a spiritual habit that guards our hearts against anxiety.",
                        "Write down one God-sighting every evening before bed.",
                        "2026-11-28T12:10:00",
                        "2026-11-28T12:10:00",
                    ),
                ],
            )

    if cur.execute("SELECT COUNT(*) FROM gratitude_entries").fetchone()[0] == 0:
        active_users = cur.execute("SELECT id FROM users WHERE role != 'public' ORDER BY id ASC").fetchall()
        for (uid,) in active_users:
            cur.executemany(
                "INSERT INTO gratitude_entries (user_id, entry_date, note, created_at) VALUES (?, ?, ?, ?)",
                [
                    (uid, "2026-12-08", f"Grateful for warm Sabbath fellowship and answered prayers at {cong_full}.", "2026-12-08T20:15:00"),
                    (uid, "2026-12-06", "Thankful for unexpected peace during a busy week and encouraging texts from Care Group.", "2026-12-06T21:00:00"),
                ],
            )

    if cur.execute("SELECT COUNT(*) FROM memory_progress").fetchone()[0] == 0:
        default_verses = [
            ("1 John 5:11-12", "And this is the testimony: that God has given us eternal life, and this life is in His Son. He who has the Son has life.", "FAST Foundations", "memorized", 5),
            ("Isaiah 41:10", "Fear not, for I am with you; be not dismayed, for I am your God. I will strengthen you, yes, I will help you, I will uphold you with My righteous right hand.", "Assurance & Peace", "practicing", 3),
            ("Isaiah 58:13-14", "If you turn away your foot from the Sabbath, from doing your pleasure on My holy day, and call the Sabbath a delight, then you shall delight yourself in the Lord.", "Adventist Identity", "practicing", 2),
            ("Hebrews 6:19", "This hope we have as an anchor of the soul, both sure and steadfast, and which enters the Presence behind the veil.", "Sanctuary & Hope", "learning", 1),
            ("Philippians 4:6-7", "Be anxious for nothing, but in everything by prayer and supplication, with thanksgiving, let your requests be made known to God; and the peace of God will guard your hearts and minds.", "Prayer & Trust", "learning", 1),
            ("Matthew 28:19-20", "Go therefore and make disciples of all the nations, baptizing them in the name of the Father and of the Son and of the Holy Spirit, and lo, I am with you always.", "Discipleship & Mission", "learning", 0),
        ]
        active_users = cur.execute("SELECT id FROM users WHERE role != 'public' ORDER BY id ASC").fetchall()
        for (uid,) in active_users:
            for vref, vtext, theme, mast, cnt in default_verses:
                cur.execute(
                    "INSERT INTO memory_progress (user_id, verse_ref, verse_text, theme, mastery, review_count, last_reviewed) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (uid, vref, vtext, theme, mast, cnt, "2026-12-08" if cnt > 0 else ""),
                )

    conn.commit()


def ensure_user_curriculum(conn, user_id):
    cur = conn.cursor()
    count = cur.execute(
        "SELECT COUNT(*) FROM bible_inventory WHERE user_id = ?", (user_id,)
    ).fetchone()[0]
    if count > 0:
        return
    now = datetime.now().isoformat(timespec="seconds")
    pastor = cur.execute("SELECT id FROM users WHERE role = 'pastor' ORDER BY id LIMIT 1").fetchone()
    if pastor and pastor[0] != user_id:
        pastor_rows = cur.execute(
            "SELECT module_key, track, title, subtitle, key_verses, content, study_guide, is_custom, sort_order FROM bible_inventory WHERE user_id = ? ORDER BY track, sort_order, id",
            (pastor[0],),
        ).fetchall()
        if pastor_rows:
            for r in pastor_rows:
                cur.execute(
                    """
                    INSERT INTO bible_inventory
                    (user_id, module_key, track, title, subtitle, key_verses, content, study_guide, status, personal_notes, is_custom, sort_order, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'not_started', '', ?, ?, ?)
                    """,
                    (user_id, r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], now),
                )
            conn.commit()
            return
    for track, order_idx, title, subtitle, verses, content, guide in BIBLE_CURRICULUM:
        mkey = f"{track}:{order_idx}"
        cur.execute(
            """
            INSERT INTO bible_inventory
            (user_id, module_key, track, title, subtitle, key_verses, content, study_guide, status, personal_notes, is_custom, sort_order, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'not_started', '', 0, ?, ?)
            """,
            (user_id, mkey, track, title, subtitle, verses, content, guide, order_idx, now),
        )
    conn.commit()


def seed_if_empty(conn, slug="west"):
    cur = conn.cursor()
    if cur.execute("SELECT COUNT(*) FROM users").fetchone()[0] > 0:
        return

    now = "2026-12-08T09:00:00"
    cur.executemany(
        "INSERT INTO devotions (day_number, title, scripture_ref, scripture_text, content, reflection_question, prayer_prompt) VALUES (?, ?, ?, ?, ?, ?, ?)",
        SHARED_DEVOTIONS,
    )

    if slug == "west":
        _seed_west(conn, now)
    elif slug == "city":
        _seed_city(conn, now)
    elif slug == "east":
        _seed_east(conn, now)
    elif slug == "lighthouse":
        _seed_lighthouse(conn, now)

    for uid in [1, 2, 3, 4]:
        ensure_user_curriculum(conn, uid)

    cur.execute("UPDATE bible_inventory SET status='mastered' WHERE user_id=4 AND sort_order <= 4")
    cur.execute("UPDATE bible_inventory SET status='studying' WHERE user_id=4 AND sort_order > 4")
    seed_elder_if_missing(conn, slug)
    seed_new_tables_if_empty(conn, slug)
    conn.commit()


def _seed_west(conn, now):
    cur = conn.cursor()
    cur.executemany(
        "INSERT INTO users (name, role, roles, title, email, avatar_initials, pin) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("Guest Visitor", "public", "public", "West Visitor", "", "GV", ""),
            ("Rachel Lin", "member", "member", "West Member • Sabbath School", "rachel.lin@gatewayadventist.org", "RL", "1111"),
            ("David Tan", "leader", "leader", "West Church Secretary", "david.tan@gatewayadventist.org", "DT", "2222"),
            ("Pastor Chris Guo", "pastor", "pastor,leader", "Senior Pastor • Gateway West", "chrisguo@adventist.org.au", "CG", "3333"),
        ],
    )
    cur.executemany(
        "INSERT INTO announcements (title, body, category, pinned, author_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("West Communion Sabbath & Courtyard Potluck", "Join Gateway West this Sabbath, Dec 12 at 11:00 AM for Communion Service followed by a shared vegetarian potluck lunch.", "Sabbath", 1, "Pastor Chris Guo", "2026-12-06T18:30:00", "2026-12-06T18:30:00"),
            ("West Community Care Pantry Packing", "Sunday Dec 13 at 9:30 AM in West Fellowship Hall — packing 60 holiday hampers for local families.", "Ministry", 1, "David Tan", "2026-12-05T14:00:00", "2026-12-05T14:00:00"),
            ("Wednesday Prayer & Daniel Circle", "7:00 PM in West Chapel for prayer and verse-by-verse study in Daniel 7.", "Prayer", 0, "Pastor Chris Guo", "2026-12-03T11:15:00", "2026-12-03T11:15:00"),
        ],
    )
    cur.executemany(
        "INSERT INTO events (title, event_date, start_time, end_time, location, category, description, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            ("West Midweek Prayer & Daniel Study", "2026-12-09", "19:00", "20:15", "West Chapel", "Prayer", "Intercessory prayer & Daniel 7 study.", "Pastor Chris Guo", now),
            ("West Sabbath School", "2026-12-12", "09:30", "10:45", "West Sanctuary", "Sabbath", "Adult, Young Adult & Children's classes.", "David Tan", now),
            ("West Communion Worship & Potluck", "2026-12-12", "11:00", "14:00", "West Main Sanctuary", "Sabbath", "Communion Sabbath followed by courtyard lunch.", "Pastor Chris Guo", now),
            ("West Care Pantry Packing", "2026-12-13", "09:30", "12:00", "West Fellowship Hall", "Outreach", "Packing 60 fresh food hampers.", "David Tan", now),
        ],
    )
    cur.executemany(
        "INSERT INTO photos (title, event_name, event_date, caption, file_path, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("Morning Light in Gateway West", "Thanksgiving Sabbath", "2026-11-28", "Sunlight streaming across the sanctuary during Sabbath worship.", "/uploads/sabbath_worship.jpg", "David Tan", now),
            ("West Courtyard Potluck", "November Fellowship Lunch", "2026-11-21", "Sharing home-cooked meals and conversation together.", "/uploads/fellowship_lunch.jpg", "David Tan", now),
            ("West Pantry Outreach", "Community Care Sunday", "2026-11-15", "Volunteers assembling fresh produce boxes.", "/uploads/community_outreach.jpg", "David Tan", now),
        ],
    )
    cur.executemany(
        "INSERT INTO public_prayers (title, body, author_name, is_anonymous, status, answer_note, pray_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [
            ("Healing & Strength for Sister Margaret", "Praying for smooth recovery during Sister Margaret's physiotherapy this week.", "Elder Samuel Osei", 0, "active", "", 21, "2026-12-05T10:15:00"),
            ("Wisdom for Friday Sabbath Schedule", "Asking Gateway West to pray for favor with my employer so I can worship with my family on Sabbath.", "Anonymous", 1, "active", "", 16, "2026-12-03T19:00:00"),
        ],
    )
    people = [
        ("Rachel Lin", "Member", "rachel.lin@gatewayadventist.org", "0412 345 101", "14 Cedar Ln", "Lin Family", "1991-04-18", "2012-06-16", "Sabbath School, Music", "", "Adult Sabbath School teacher."),
        ("David Tan", "Member", "david.tan@gatewayadventist.org", "0412 345 102", "88 Oakridge Rd", "Tan Family", "1984-09-02", "2005-03-19", "Secretary, Outreach", "", "West Church Secretary."),
        ("Elder Samuel Osei", "Member", "samuel.osei@gatewayadventist.org", "0412 345 104", "21 Willowbrook Ave", "Osei Family", "1968-02-27", "1994-08-12", "Head Elder", "", "Head Elder for West."),
        ("Margaret Holloway", "Member", "m.holloway@gatewayadventist.org", "0412 345 105", "5 Sunset Villas", "Holloway", "1945-07-09", "1972-10-07", "Prayer Chain", "", "Enjoys home visits."),
        ("Noah Patel", "Seeker", "noah.patel@example.com", "0412 345 201", "73 Riverbend Dr", "Patel", "1996-08-15", "", "Young Adults", "Lesson 6 of 10", "Studying weekly."),
        ("Liam & Chloe Chen", "Seeker", "liam.chen@example.com", "0412 345 203", "56 Meadowview Way", "Chen Family", "1990-10-25", "", "Children's Ministry", "Lesson 8 of 10", "Preparing for 2027 baptism."),
    ]
    cur.executemany(
        "INSERT INTO directory_people (full_name, status, email, phone, address, household, birthday, baptism_date, ministries, seeker_stage, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [p + (now, now) for p in people],
    )
    _seed_common_sessions_and_personal(conn, now, "West", "David Tan", [(4, "Home Visit", "Shared Psalm 23 and tea with Sister Margaret.", "2026-12-18", "Scheduled"), (6, "Bible Study", "Completed Lesson 8 on the Sabbath Gift with Liam & Chloe.", "2026-12-10", "Needs Follow-up")])


def _seed_city(conn, now):
    cur = conn.cursor()
    cur.executemany(
        "INSERT INTO users (name, role, roles, title, email, avatar_initials, pin) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("Guest Visitor", "public", "public", "City Visitor", "", "GV", ""),
            ("Chloe Park", "member", "member", "City Member • Worship Team", "chloe.park@gatewayadventist.org", "CP", "1111"),
            ("Daniel Lim", "leader", "leader", "City Congregation Secretary", "daniel.lim@gatewayadventist.org", "DL", "2222"),
            ("Pastor Chris Guo", "pastor", "pastor,leader", "Senior Pastor • Gateway City", "chrisguo@adventist.org.au", "CG", "3333"),
        ],
    )
    cur.executemany(
        "INSERT INTO announcements (title, body, category, pinned, author_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("Gateway City: Sabbath Campus Worship & Lunch", "This Sabbath Dec 12 at 10:30 AM at the CBD Hub Auditorium. University students and young professionals—stay after worship for our free City Lunch!", "Sabbath", 1, "Pastor Chris Guo", "2026-12-06T12:00:00", "2026-12-06T12:00:00"),
            ("City Friday Night Vespers & Supper Club", "Join us Friday Dec 11 at 6:30 PM on Level 3 Terrace for acoustic praise, testimonies, and warm soup.", "Youth", 1, "Daniel Lim", "2026-12-05T10:30:00", "2026-12-05T10:30:00"),
            ("CBD Homeless Care Walk", "Meeting Saturday Dec 19 at 4:00 PM at City Central Plaza to distribute care packs and warm meals.", "Ministry", 0, "Daniel Lim", "2026-12-04T09:00:00", "2026-12-04T09:00:00"),
        ],
    )
    cur.executemany(
        "INSERT INTO events (title, event_date, start_time, end_time, location, category, description, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            ("City Friday Vespers & Supper Club", "2026-12-11", "18:30", "20:30", "CBD Hub Terrace", "Youth", "Welcoming Sabbath with young adults and students.", "Daniel Lim", now),
            ("Gateway City Sabbath Worship", "2026-12-12", "10:30", "12:15", "CBD Hub Auditorium", "Sabbath", "Contemporary worship & message by Pastor Chris Guo.", "Pastor Chris Guo", now),
            ("City Student & Young Adult Lunch", "2026-12-12", "12:30", "14:00", "CBD Hub Lounge", "Fellowship", "Fresh lunch for all visitors, students, and members.", "Daniel Lim", now),
            ("City Leadership Planning Night", "2026-12-16", "19:00", "20:30", "CBD Room B", "Leadership", "2027 university orientation & small group planning.", "Daniel Lim", now),
            ("CBD Street Care Outreach", "2026-12-19", "16:00", "18:00", "City Central Plaza", "Outreach", "Serving warm meals and winter care packs downtown.", "Daniel Lim", now),
        ],
    )
    cur.executemany(
        "INSERT INTO photos (title, event_name, event_date, caption, file_path, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("Gateway City Worship Morning", "November Sabbath Gathering", "2026-11-28", "Packed morning service with visiting uni students and young families.", "/uploads/sabbath_worship.jpg", "Daniel Lim", now),
            ("City Care Packs Preparation", "Downtown Outreach Day", "2026-11-22", "City volunteers packing fresh fruit and hygiene kits for downtown neighbors.", "/uploads/community_outreach.jpg", "Daniel Lim", now),
        ],
    )
    cur.executemany(
        "INSERT INTO public_prayers (title, body, author_name, is_anonymous, status, answer_note, pray_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [
            ("University Final Exams Peace", "Praying for all Gateway City university students sitting final exams and thesis defenses this month.", "Chloe Park", 0, "active", "", 18, "2026-12-06T08:30:00"),
            ("Praise: New Venue Lease Renewed!", "God opened the door to renew our CBD Hub auditorium lease for all of 2027 at a discounted rate!", "Daniel Lim", 0, "answered", "Lease signed Dec 4 — praising God for His provision!", 27, "2026-11-29T11:00:00"),
        ],
    )
    people = [
        ("Daniel Lim", "Member", "daniel.lim@gatewayadventist.org", "0421 110 201", "Apt 12, 400 George St", "Lim Household", "1989-03-14", "2011-05-21", "Secretary, Small Groups", "", "City Congregation Secretary."),
        ("Chloe Park", "Member", "chloe.park@gatewayadventist.org", "0421 110 202", "88 Harbour Walk", "Park Household", "1997-07-22", "2016-11-12", "Worship, Youth", "", "Leads City acoustic worship team."),
        ("Elder Marcus Reed", "Member", "marcus.reed@gatewayadventist.org", "0421 110 203", "15 Parkview Terrace", "Reed Family", "1979-11-08", "2001-04-14", "Head Elder, Finance", "", "City Head Elder & mentor."),
        ("Aisha Rahman", "Seeker", "aisha.r@example.com", "0421 110 204", "Uni Village Block C", "Rahman", "2001-02-19", "", "Campus Fellowship", "Lesson 3 of 10 (Who Is God)", "Attended Friday Vespers; loves Scripture discussion."),
        ("Ethan & Maya Brooks", "Member", "ethan.b@gatewayadventist.org", "0421 110 205", "204 Civic Ave", "Brooks Family", "1992-06-30", "2018-09-08", "Hospitality, Outreach", "", "Host Thursday downtown home group."),
        ("Lucas Silva", "Seeker", "lucas.silva@example.com", "0421 110 206", "77 Market St", "Silva", "1995-09-12", "", "Young Adults", "Lesson 5 of 10 (Prayer)", "Architect working in CBD; attending 4 weeks straight."),
    ]
    cur.executemany(
        "INSERT INTO directory_people (full_name, status, email, phone, address, household, birthday, baptism_date, ministries, seeker_stage, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [p + (now, now) for p in people],
    )
    _seed_common_sessions_and_personal(conn, now, "City", "Daniel Lim", [(4, "Coffee / Mentoring", "Met Aisha near campus to talk through Lesson 3 and pray for her exams.", "2026-12-12", "Needs Follow-up"), (6, "Bible Study", "Great conversation with Lucas on daily prayer and Sabbath rest.", "2026-12-15", "Scheduled")])


def _seed_east(conn, now):
    cur = conn.cursor()
    cur.executemany(
        "INSERT INTO users (name, role, roles, title, email, avatar_initials, pin) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("Guest Visitor", "public", "public", "East Visitor", "", "GV", ""),
            ("Grace Nguyen", "member", "member", "East Member • Children's Ministry", "grace.n@gatewayadventist.org", "GN", "1111"),
            ("Peter Sharma", "leader", "leader", "East Congregation Secretary", "peter.sharma@gatewayadventist.org", "PS", "2222"),
            ("Pastor Chris Guo", "pastor", "pastor,leader", "Senior Pastor • Gateway East", "chrisguo@adventist.org.au", "CG", "3333"),
        ],
    )
    cur.executemany(
        "INSERT INTO announcements (title, body, category, pinned, author_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("Gateway East: Family Sabbath & Pathfinder Investiture", "Come celebrate our Eastside Pathfinders and Adventurers this Sabbath Dec 12 at 11:00 AM! Special family potluck in the East Lawn afterward.", "Sabbath", 1, "Pastor Chris Guo", "2026-12-06T16:00:00", "2026-12-06T16:00:00"),
            ("Eastside Multicultural Christmas Choir", "Rehearsal continues Thursday Dec 10 at 7:00 PM in East Sanctuary for our December 19 Christmas Cantata.", "Ministry", 1, "Peter Sharma", "2026-12-05T11:00:00", "2026-12-05T11:00:00"),
            ("Senior Care Morning Tea", "Join our Eastside Deacons & Seniors on Tuesday Dec 15 at 10:00 AM for hymns, scones, and fellowship.", "General", 0, "Peter Sharma", "2026-12-03T13:30:00", "2026-12-03T13:30:00"),
        ],
    )
    cur.executemany(
        "INSERT INTO events (title, event_date, start_time, end_time, location, category, description, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            ("East Choir Rehearsal", "2026-12-10", "19:00", "20:30", "East Sanctuary", "Sabbath", "Final prep for Christmas Cantata.", "Peter Sharma", now),
            ("East Sabbath School & Family Worship", "2026-12-12", "09:30", "12:30", "East Sanctuary", "Sabbath", "Pathfinder Investiture Sabbath & Lawn Potluck.", "Pastor Chris Guo", now),
            ("East Seniors Morning Tea", "2026-12-15", "10:00", "11:45", "East Hall", "Fellowship", "Warm fellowship, devotions, and morning tea.", "Peter Sharma", now),
            ("East Board Meeting", "2026-12-17", "19:00", "20:45", "East Board Room", "Leadership", "2027 children's wing refurbishment & ministry roster.", "Peter Sharma", now),
        ],
    )
    cur.executemany(
        "INSERT INTO photos (title, event_name, event_date, caption, file_path, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("Eastside Family Lawn Potluck", "Multicultural Fellowship Day", "2026-11-21", "Families sharing favorite dishes from across the Eastside community.", "/uploads/fellowship_lunch.jpg", "Peter Sharma", now),
            ("East Sanctuary Sabbath", "Family Dedication Sabbath", "2026-11-14", "Celebrating baby dedications and worship together.", "/uploads/sabbath_worship.jpg", "Peter Sharma", now),
        ],
    )
    cur.executemany(
        "INSERT INTO public_prayers (title, body, author_name, is_anonymous, status, answer_note, pray_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [
            ("Blessing Over Our Eastside Children & Families", "Praying for joyful faith and protection over every Pathfinder, Adventurer, and parent as the school year wraps up.", "Grace Nguyen", 0, "active", "", 22, "2026-12-06T09:15:00"),
            ("Recovery After Surgery for Uncle Robert", "Please pray for swift healing and comfort for Robert following his shoulder surgery.", "Peter Sharma", 0, "active", "", 15, "2026-12-04T17:00:00"),
        ],
    )
    people = [
        ("Peter Sharma", "Member", "peter.sharma@gatewayadventist.org", "0431 220 301", "9 Magnolia Ave", "Sharma Family", "1981-08-09", "2004-06-12", "Secretary, Choir", "", "East Congregation Secretary."),
        ("Grace Nguyen", "Member", "grace.n@gatewayadventist.org", "0431 220 302", "24 Jacaranda Dr", "Nguyen Family", "1987-05-16", "2009-10-18", "Children's Ministry, Adventurers", "", "Coordinates Adventurer Club."),
        ("Elder Robert Alvarez", "Member", "robert.a@gatewayadventist.org", "0431 220 303", "61 Banksia Ct", "Alvarez Family", "1962-12-01", "1988-03-26", "Head Elder", "", "Recovering from shoulder surgery."),
        ("Priya & Arjun Nair", "Member", "priya.nair@gatewayadventist.org", "0431 220 304", "18 Eucalyptus Rd", "Nair Family", "1985-04-04", "2014-07-19", "Pathfinders, Hospitality", "", "Pathfinder Directors."),
        ("Mei-Ling Zhou", "Seeker", "meiling.z@example.com", "0431 220 305", "45 Wattle St", "Zhou Family", "1988-11-28", "", "Children's Ministry", "Lesson 4 of 10 (Assurance)", "Daughter attends Adventurers; excited about Bible study."),
        ("Jordan & Tessa Cole", "Visitor", "jordan.cole@example.com", "0431 220 306", "102 Sunrise Way", "Cole Family", "1990-01-20", "", "", "Visiting 2nd week", "Moved to Eastside last month."),
    ]
    cur.executemany(
        "INSERT INTO directory_people (full_name, status, email, phone, address, household, birthday, baptism_date, ministries, seeker_stage, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [p + (now, now) for p in people],
    )
    _seed_common_sessions_and_personal(conn, now, "East", "Peter Sharma", [(3, "Hospital Visit", "Visited Elder Robert post-op; prayed together with his wife for steady recovery.", "2026-12-11", "Needs Follow-up"), (5, "Home Visit", "Warm afternoon visit with Mei-Ling; started Lesson 4 on Grace.", "2026-12-16", "Scheduled")])


def _seed_lighthouse(conn, now):
    cur = conn.cursor()
    cur.executemany(
        "INSERT INTO users (name, role, roles, title, email, avatar_initials, pin) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("Guest Visitor", "public", "public", "Lighthouse Visitor", "", "GV", ""),
            ("Esther Huang", "member", "member", "Lighthouse Member • Welcome Team", "esther.h@gatewayadventist.org", "EH", "1111"),
            ("Kevin Lau", "leader", "leader", "Lighthouse Secretary & Elder", "kevin.lau@gatewayadventist.org", "KL", "2222"),
            ("Pastor Chris Guo", "pastor", "pastor,leader", "Senior Pastor • Gateway Lighthouse", "chrisguo@adventist.org.au", "CG", "3333"),
        ],
    )
    cur.executemany(
        "INSERT INTO announcements (title, body, category, pinned, author_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("Lighthouse Bible Discovery Café & Sabbath Service", "Welcome to Gateway Lighthouse! Join us this Sabbath Dec 12 at 10:00 AM for interactive Discovery Bible groups, 11:15 AM worship, and hot lunch fellowship.", "Sabbath", 1, "Pastor Chris Guo", "2026-12-06T19:00:00", "2026-12-06T19:00:00"),
            ("Lighthouse Christmas Carols & Community Dinner", "Invite your friends and neighbors on Saturday evening Dec 19 at 6:30 PM for candlelight carols, stories of hope, and a free festive dinner.", "Ministry", 1, "Kevin Lau", "2026-12-05T15:00:00", "2026-12-05T15:00:00"),
            ("Tuesday Mandarin & English Prayer Line", "Every Tuesday at 8:00 PM — 30 minutes of united prayer for our seekers, families, and neighbors.", "Prayer", 0, "Pastor Chris Guo", "2026-12-04T10:00:00", "2026-12-04T10:00:00"),
        ],
    )
    cur.executemany(
        "INSERT INTO events (title, event_date, start_time, end_time, location, category, description, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            ("Lighthouse United Prayer Night", "2026-12-08", "20:00", "20:45", "Lighthouse Prayer Room & Zoom", "Prayer", "Bilingual intercessory prayer for seekers and families.", "Pastor Chris Guo", now),
            ("Lighthouse Discovery Bible Café", "2026-12-12", "10:00", "11:00", "Lighthouse Café Hall", "Sabbath", "Friendly small-table Scripture discovery for members & seekers.", "Kevin Lau", now),
            ("Lighthouse Worship & Hot Lunch", "2026-12-12", "11:15", "14:00", "Lighthouse Sanctuary", "Sabbath", "Message: 'A Light on a Hill' followed by shared meal.", "Pastor Chris Guo", now),
            ("Lighthouse Candlelight Carols & Dinner", "2026-12-19", "18:30", "20:30", "Lighthouse Courtyard", "Outreach", "Community Christmas celebration — bring a friend!", "Kevin Lau", now),
        ],
    )
    cur.executemany(
        "INSERT INTO photos (title, event_name, event_date, caption, file_path, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("Lighthouse Community Care Hampers", "November Beacon Outreach", "2026-11-22", "Lighthouse team preparing fresh produce and handwritten welcome cards for neighbors.", "/uploads/community_outreach.jpg", "Kevin Lau", now),
            ("Lighthouse Courtyard Lunch", "Welcome Sabbath", "2026-11-15", "New friends and church family lingering around the lunch table.", "/uploads/fellowship_lunch.jpg", "Kevin Lau", now),
        ],
    )
    cur.executemany(
        "INSERT INTO public_prayers (title, body, author_name, is_anonymous, status, answer_note, pray_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [
            ("Hearts Open for Christmas Carols Outreach", "Praying that 30+ community neighbors attend our Dec 19 Candlelight Carols and experience the warmth of Jesus.", "Kevin Lau", 0, "active", "", 25, "2026-12-06T09:00:00"),
            ("Praise: Two Seekers Joined Baptismal Class!", "So thankful that Wei and Jason decided to begin baptismal preparation with Pastor Chris this week!", "Esther Huang", 0, "answered", "Both started Lesson 7 together on Friday evening!", 34, "2026-12-01T14:00:00"),
        ],
    )
    people = [
        ("Kevin Lau", "Member", "kevin.lau@gatewayadventist.org", "0441 330 401", "7 Beacon Cres", "Lau Family", "1983-01-11", "2008-08-09", "Secretary, Elder, Outreach", "", "Lighthouse Secretary & Elder."),
        ("Esther Huang", "Member", "esther.h@gatewayadventist.org", "0441 330 402", "33 Lantern Way", "Huang Family", "1991-09-24", "2013-04-20", "Welcome Team, Discovery Café", "", "Leads Lighthouse Hospitality."),
        ("Dr. Jonathan Wu", "Member", "jon.wu@gatewayadventist.org", "0441 330 403", "12 Bayview Rd", "Wu Family", "1976-06-15", "1999-11-06", "Health Ministry, Prayer", "", "Runs Lighthouse Health Seminars."),
        ("Wei Zhang", "Seeker", "wei.zhang@example.com", "0441 330 404", "89 Harbor St", "Zhang Family", "1986-03-07", "", "Discovery Café", "Lesson 7 of 10 (Hope Beyond Grave)", "Started baptismal prep with Pastor Chris."),
        ("Jason & Lily Ho", "Seeker", "jason.ho@example.com", "0441 330 405", "51 Cove Ave", "Ho Family", "1989-12-19", "", "Discovery Café", "Lesson 7 of 10 (Hope Beyond Grave)", "Met through Health Seminar; eager learners."),
        ("Grace O'Connor", "Visitor", "grace.oc@example.com", "0441 330 406", "14 Pier Ln", "O'Connor", "1994-05-03", "", "", "First-time guest", "Invited by Esther for Christmas Carols."),
    ]
    cur.executemany(
        "INSERT INTO directory_people (full_name, status, email, phone, address, household, birthday, baptism_date, ministries, seeker_stage, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [p + (now, now) for p in people],
    )
    _seed_common_sessions_and_personal(conn, now, "Lighthouse", "Kevin Lau", [(4, "Bible Study", "Walked through Lesson 7 with Wei; expressed clear desire to follow Jesus in baptism.", "2026-12-11", "Needs Follow-up"), (5, "Home Visit", "Dinner and Bible study at Jason & Lily's home; prayed for their parents.", "2026-12-14", "Scheduled")])


def _seed_common_sessions_and_personal(conn, now, cong_name, secretary_name, visit_specs):
    cur = conn.cursor()
    # Attendance sessions
    sessions_data = [
        ("2026-11-21", "Divine Worship", 5, f"{cong_name} fellowship Sabbath.", [1, 2, 3, 4, 5]),
        ("2026-11-28", "Divine Worship", 7, f"{cong_name} Thanksgiving Sabbath.", [1, 2, 3, 4, 5, 6]),
        ("2026-12-05", "Divine Worship", 6, f"First Sabbath of December at Gateway {cong_name}.", [1, 2, 3, 4, 5]),
    ]
    for s_date, s_type, v_count, s_notes, present_ids in sessions_data:
        cur.execute(
            "INSERT INTO attendance_sessions (service_date, service_type, visitor_count, notes, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (s_date, s_type, v_count, s_notes, secretary_name, now),
        )
        sid = cur.lastrowid
        for pid in range(1, 7):
            cur.execute(
                "INSERT INTO attendance_records (session_id, person_id, present) VALUES (?, ?, ?)",
                (sid, pid, 1 if pid in present_ids else 0),
            )

    # Leadership Minutes & Decisions
    cur.execute(
        "INSERT INTO leadership_minutes (title, meeting_date, meeting_type, attendees, secretary, summary, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (
            f"Gateway {cong_name} — November Leadership Board",
            "2026-11-18",
            "Church Board",
            f"Pastor Chris Guo, {secretary_name}, Local Elders & Ministry Leads",
            secretary_name,
            f"Approved Gateway {cong_name} December outreach calendar and Q1 2027 discipleship groups.",
            f"1. Opening devotion led by Pastor Chris Guo.\n2. Reviewed Gateway {cong_name} weekly attendance growth and seeker follow-up.\n3. Voted holiday community outreach budget and venue schedule.\n4. Approved launching FAST Scripture Memory small groups in January 2027.",
            now,
        ),
    )
    mid = cur.lastrowid
    cur.executemany(
        "INSERT INTO leadership_decisions (minute_id, motion_number, title, category, outcome, status, owner, decision_date, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (mid, "2026-11-01", f"Approve Gateway {cong_name} December Outreach Budget", "Finance", "Carried", "Active", secretary_name, "2026-11-18", f"Approved local outreach funds for Gateway {cong_name} December ministry."),
            (mid, "2026-11-02", f"Launch {cong_name} FAST Discipleship Group (Jan 2027)", "Ministry", "Carried", "Active", "Pastor Chris Guo", "2026-11-18", "12-week scripture memory and Bible study training cohort."),
        ],
    )

    # Pastoral Visits & Notes
    for person_id, vtype, summary, fdate, fstatus in visit_specs:
        cur.execute(
            "INSERT INTO pastoral_visits (person_id, visit_date, visit_type, visitors, summary, prayer_points, follow_up_date, follow_up_status, created_by, created_at) VALUES (?, '2026-12-03', ?, 'Pastor Chris Guo', ?, 'Peace, spiritual growth, and family blessing.', ?, ?, 'Pastor Chris Guo', ?)",
            (person_id, vtype, summary, fdate, fstatus, now),
        )
        cur.execute(
            "INSERT INTO pastoral_notes (person_id, category, note, is_flagged, created_by, created_at) VALUES (?, 'Care Note', ?, 1, 'Pastor Chris Guo', ?)",
            (person_id, f"Gateway {cong_name} care follow-up: {summary}", now),
        )

    # Personal Prayers for member (2) & Pastor Chris Guo (4)
    cur.executemany(
        "INSERT INTO personal_prayers (user_id, title, body, category, status, answer_note, is_published, publish_anonymous, public_prayer_id, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, 0, NULL, ?)",
        [
            (2, f"Growing Deeper at Gateway {cong_name}", f"Lord, help me love and serve our Gateway {cong_name} family faithfully this season.", "Personal", "praying", "", now),
            (4, f"Shepherding Gateway {cong_name}", f"Father, bless every household, leader, and seeker in Gateway {cong_name} with Your presence and peace.", "Ministry", "praying", "", now),
        ],
    )


if __name__ == "__main__":
    init_all_dbs()
    print("All 4 Gateway Adventist Center congregation databases initialized in", DATA_DIR)
