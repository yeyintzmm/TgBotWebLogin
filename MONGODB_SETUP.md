# MongoDB ပြင်ဆင်နည်း

Y2Z Engine v2.1 backend သည် account, usage counter, UI theme နှင့် Zernio credential များကို MongoDB တွင် သိမ်းသည်။ Browser ထဲတွင် MongoDB URI မထည့်ပါနှင့်။ Backend ကိုတင်ထားသည့် hosting service ၏ server-side Environment Variables/Secrets ထဲတွင်သာ ထည့်ပါ။

## လိုအပ်ချက်နှင့် Environment Variables

MongoDB driver v7 အတွက် Node.js `20.19.0` သို့မဟုတ် အထက်လိုအပ်သည်။

- `MONGODB_URI` — MongoDB connection string။ Database user အတွက် လိုအပ်သည့် read and write permissions ပေးပါ။
- `MONGODB_DB` — database အမည်၊ မသတ်မှတ်လျှင် `y2z_engine` ကို သုံးမည်။
- `SESSION_SECRET` — အားကောင်းပြီး ခန့်မှန်းမရသော secret။ Session များနှင့် သိမ်းထားသော Zernio key များကို ကာကွယ်ရန် အသုံးပြုသည်။ တန်ဖိုးပြောင်းလဲလျှင် ယခင် encrypted Zernio key များကို ပြန်ဖတ်မရနိုင်သောကြောင့် တည်ငြိမ်စွာထားပါ။

ထို့အပြင် Telegram login အတွက် backend သုံးနေသည့် `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_CLIENT_ID` စသည်တို့ကို မူလအတိုင်း server-side secret အဖြစ်ထားပါ။

## အသုံးပြုသော Collection များ

- `users` — အသုံးပြုသူအကောင့်နှင့် membership အချက်အလက်။
- `usage` — နေ့စဉ်အသုံးပြုမှုနှင့် စုစုပေါင်း counter။
- `ui_theme` — ပိုင်ရှင်၏ global UI settings။
- `zernio_credentials` — user တစ်ဦးချင်းစီ၏ encrypted Zernio key။

Backend စတင်ချိန်တွင် MongoDB ကို ချိတ်ဆက်မရပါက server သည် မစတင်ပါ။ MongoDB URI/Network Access/Database User ကို စစ်ပြီး ပြန် deploy လုပ်ပါ။ Connection string ထဲရှိ username/password ကို URL encoding လုပ်ရန်လိုနိုင်သည်။

## JSON ဒေတာဟောင်းမှ အလိုအလျောက်တင်သွင်းခြင်း

Backend ၏ `Backend/db/users.json`, `usage.json`, သို့မဟုတ် `ui-theme.json` ဖိုင်များ ရှိနေပြီး သက်ဆိုင်ရာ MongoDB collection များ ဗလာဖြစ်နေပါက ပထမဆုံးစတင်ချိန်တွင် တစ်ကြိမ်တင်သွင်းမည်။ MongoDB collection ထဲတွင် ဒေတာရှိပြီးသားဆိုလျှင် ထို collection ကို JSON ဖြင့် ထပ်မံမရေးပါ။

ယခင် Supabase project ထဲက Zernio credentials ကို ဤ repository က အလိုအလျောက်ရွှေ့မပေးနိုင်ပါ—Supabase database access မပါဝင်သောကြောင့်ဖြစ်သည်။ MongoDB ကိုချိတ်ပြီးနောက် user များအနေဖြင့် Zernio key ကို ပြန်လည်ချိတ်ဆက်/သိမ်းဆည်းရန် လိုပါမည်။ `SESSION_SECRET` ကို မပြောင်းပါနှင့်၊ အဟောင်း encrypted key ကို ရွှေ့သည့် custom export/import လုပ်မည်ဆိုပါက key တူနေရပါမည်။

## လုံခြုံရေး

MongoDB URI, database password, Telegram token, session secret နှင့် Zernio key များကို GitHub, browser configuration, public issue, screenshot တို့တွင် မတင်ပါနှင့်။ Production မှာ network access ကို шаардлагိုက်သော server များအထိ ကန့်သတ်ထားပါ။
