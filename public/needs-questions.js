// tools/onboarding/questions.js — 導入前問卷的題目（唯一一份；業主 2026-11-05 決定 1A）
//
//   · 新診所在 questionnaire.html 填一次 → 下載答案檔（JSON）寄給我們 → node scripts/new-clinic.js 讀它建設定。
//   · 頁面（瀏覽器）和 node（scripts/new-clinic.js、tests/suites/onboarding-form.js）都載這一份。
//   · 每一題：{ id, section, label, help, type, options?, default?, required?, map: { to, key?, path?, note? } }
//       type：text｜textarea｜select｜multi｜bool｜number｜time-table｜list｜color｜date｜roles（職位對照）｜flow（流程對焦）
//       ask：業務陪同填寫時顯示的「業務問法」（客人自己填看不到）
//       flow 題另有 steps（系統預設步驟 [{ who, do }]）、adjust（已經可以設定的地方）
//   · 2026-12-22 業主：這份改名「需求對焦表」，取代導入前問卷，簽約前就讓客人（或業務陪同）填完：
//       先對焦「你們的團隊」「流程」，再填設定；每一題「不一樣」都會進 new-clinic 產生的需求追蹤清單，導入時逐條處理（問過就要做到，不再重問）
//       map.to：clinic_json（寫進 clinics/<代號>.json）｜setting（clinic_settings／設定版本，setup-clinic 的 settings 步套）
//               ｜setup（setup-clinic 另外處理：法人、急救醫院、第一個管理者帳號）｜manual（人工設定，new-clinic 會列進清單）
//       map.pending：這個設定的資料庫結構還在別的 migration 做（測試只記略過、不算失敗）
//       showIf：{ id, eq } 或 { id, in: [...] } 或 { id, has: 值 }（多選有勾）或 { id, gt: 數字 }；不符合就不顯示、不檢查、不輸出
//   · ⛔ 不收任何金鑰、密碼：那些在系統裡「系統管理 → 對外串接」貼。
//   · 新增「每家診所會不一樣」的設定時，同一批要在這裡加題目，並在 docs/需求表草稿.md 的對照表補一行。
(function (root) {
  'use strict';

  const VERSION = 1;
  const FORM = 'goodlife-onboarding';

  const SECTIONS = [
    { id: 'team', title: '你們的團隊', desc: '每個職位選「有／別人兼／沒有」，我們照這個開帳號和權限。' },
    { id: 'flows', title: '流程對焦', desc: '系統預設誰做哪一步。不一樣的寫下你們的做法。' },
    { id: 'basic', title: '基本資料', desc: '診所名稱、品牌顏色、聯絡方式。' },
    { id: 'booking', title: '營業與預約', desc: '營業時間、線上預約、客人建檔。' },
    { id: 'payment', title: '收款與單據', desc: '開什麼單、收哪些付款方式、刷卡手續費、打折要不要核准。' },
    { id: 'staff', title: '人事與薪資', desc: '獎金、打卡、試用期。獎金照你們的寫法，由我們在系統的「獎金規則」頁設定好給你確認。' },
    { id: 'inventory', title: '庫存', desc: '要不要用系統管庫存。' },
    { id: 'integrations', title: '對外串接', desc: '只問有沒有、用哪個帳號。金鑰、密碼不要填在這裡。' },
    { id: 'golive', title: '舊資料與上線安排', desc: '哪天上線、舊資料怎麼搬。' },
  ];

  const TYPES = ['text', 'textarea', 'select', 'multi', 'bool', 'number', 'time-table', 'list', 'color', 'date', 'roles', 'flow'];
  const MAP_TO = ['clinic_json', 'setting', 'setup', 'manual'];
  // 系統的職位（跟資料庫 _perm_roles() 同一份；員工自助每個人都有，不列）。desc 寫給診所看
  const ROLES = [
    { code: 'OWN', name: '業主', desc: '營收財報、退費與大額核准' },
    { code: 'ADM', name: '系統管理', desc: '系統設定、帳號、串接' },
    { code: 'MGR', name: '店長', desc: '預約、排班、簽核、業績' },
    { code: 'DOC', name: '醫師', desc: '病歷、診斷、照片' },
    { code: 'NUR', name: '護理師', desc: '跟診、耗材、核對執行單' },
    { code: 'CSL', name: '諮詢師', desc: '諮詢、開單、追蹤客人' },
    { code: 'BCN', name: '美容師', desc: '美容療程、開單、手技費' },
    { code: 'REC', name: '櫃台', desc: '預約、報到、結帳、提醒' },
    { code: 'HRA', name: '行政會計', desc: '請款、薪資、帳號、月結' },
    { code: 'ACC', name: '會計', desc: '傳票、對帳、報稅' },
  ];
  const ROLE_HAS = [{ value: 'yes', label: '有' }, { value: 'merge', label: '別人兼' }, { value: 'no', label: '沒有' }];
  const FLOW_CHOICES = [{ value: 'same', label: '一樣' }, { value: 'diff', label: '不一樣' }, { value: 'na', label: '沒有這流程' }];
  const WEEKDAYS = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

  // 建檔可以設成必填的欄位（跟資料庫 onboarding_field_catalog() 同一份順序；姓名、手機一定要填，不列出來選）
  const ONBOARDING_FIELDS = [
    { value: 'gender', label: '性別' },
    { value: 'birthday', label: '生日' },
    { value: 'id_masked', label: '身分證（外籍填護照）' },
    { value: 'address', label: '地址' },
    { value: 'occupation', label: '職業' },
    { value: 'marital', label: '婚姻' },
    { value: 'referral_source', label: '如何認識本院' },
  ];
  const ONBOARDING_ORDER = ['full_name', 'phone', 'gender', 'birthday', 'id_masked', 'address', 'occupation', 'marital', 'referral_source'];

  const DEFAULT_HOURS = { 0: null, 1: { start: '11:00', end: '20:00' }, 2: { start: '11:00', end: '20:00' }, 3: { start: '11:00', end: '20:00' },
    4: { start: '11:00', end: '20:00' }, 5: { start: '11:00', end: '20:00' }, 6: { start: '11:00', end: '20:00' } };

  const MANUAL_BONUS = '第一家導入時人工設定（目前算法寫在系統裡，不會自動套用）';
  // 業主 2026-11-06（獎金規則設定 0037）：諮詢師／美容師個人獎金、團體獎金、店長保障、年資加級改成「獎金規則」頁設定
  const MANUAL_BONUS_RULES = '照答案在系統的「獎金規則」頁（行政會計 → 💰 薪資 → 🎯 獎金規則）改好按儲存（clinic_settings.bonus_rules，有版本與生效日；導入進度要按過才算完成）';

  const QUESTIONS = [
    // ── 你們的團隊（2026-12-22 需求對焦表）──
    { id: 'team_roles', section: 'team', type: 'roles',
      label: '你們有哪些職位？',
      help: '沒有專人做的選「別人兼」，再選由誰兼（例：沒有會計，由行政兼）。選「有」可以填人數和你們平常的叫法。',
      ask: '請客人從業主開始，一個職位一個職位講：有沒有這個人、幾位、平常怎麼稱呼；沒有的話這件事是誰在做。',
      map: { to: 'manual', note: '開帳號、權限照這份對照（每個帳號一個職位；同時做諮詢和美容的用諮詢師＋醫美師身分）；「由誰兼」的工作要在權限設定把那個職位的功能打開，照需求追蹤清單逐條確認' } },
    { id: 'team_current_tools', section: 'team', type: 'textarea', maxLength: 300,
      label: '你們現在用什麼管理預約、結帳、病歷？',
      help: '例：○○診所系統、Excel、紙本預約簿、LINE 記事本。用過其他系統也請寫。',
      ask: '問現在每天開店最先打開的是什麼；預約、收錢、病歷、薪資各自記在哪裡。',
      map: { to: 'manual', note: '決定舊資料怎麼搬（對照「舊資料與上線安排」那頁）、教育訓練從哪裡講起' } },
    { id: 'team_pain_points', section: 'team', type: 'textarea', maxLength: 600,
      label: '現在最困擾、最想改善的三件事',
      help: '例：月底對帳要花兩天、諮詢師業績常算錯、客人回訪沒人追。我們導入時會先把這幾件做好。',
      ask: '請客人講最近一次「很麻煩」或「出錯」的事，追問：多久發生一次、誰在處理、花多少時間。',
      map: { to: 'manual', note: '導入第一週優先處理；上線後一個月回訪逐條確認有沒有改善' } },

    // ── 流程對焦 ──
    { id: 'flow_booking', section: 'flows', type: 'flow',
      label: '① 預約',
      steps: [
        { who: '櫃台', do: '電話、私訊來的客人，在「新增預約」排時段；新客可以先快速預約，來了再建檔' },
        { who: '客人', do: '自己在線上預約頁或 LINE 預約' },
        { who: '櫃台', do: '在「預約申請」看過再核准，核准後才成立' },
        { who: '櫃台', do: '改期、取消、爽約在預約詳情處理' },
      ],
      adjust: ['線上預約要不要櫃台確認才成立、每格幾位、最晚幾小時前可約', '哪些職位可以排預約（店長、諮詢師、美容師預設可以）', '爽約第幾次起沒收預收款'],
      ask: '問：客人通常從哪裡約（電話、LINE、IG）？誰接？醫師的時段誰能排？線上約要不要人先看過？',
      map: { to: 'manual', note: '線上預約設定、權限表（預約表、新增預約、預約申請）、爽約規則；營業時間、時段長度在後面「營業與預約」那頁已問' } },
    { id: 'online_booking_confirm', section: 'flows', type: 'select',
      options: [{ value: 'counter', label: '櫃台看過、核准才成立（系統預設）' }, { value: 'auto', label: '客人約了就成立' }, { value: 'off', label: '不開放線上預約' }],
      label: '客人在線上約的時段，怎樣才算成立？',
      ask: '問：客人自己約的，你們會不會先看一下再回覆？怕不怕被亂約？',
      map: { to: 'manual', note: '線上預約設定（要不要櫃台確認才成立）；不開放就在設定關掉線上預約' } },
    { id: 'flow_checkin', section: 'flows', type: 'flow',
      label: '② 報到、在店、送客',
      steps: [
        { who: '櫃台', do: '客人到了按「報到」；臨時走進來的先補一筆預約' },
        { who: '全員', do: '在「在店客戶」看到誰在店、做到哪裡、誰在服務' },
        { who: '護理師、美容師', do: '服務完登記手技費' },
        { who: '櫃台等', do: '按「離店」送客；有錢沒收會提醒' },
      ],
      adjust: ['要不要提醒櫃台客人還沒綁 LINE'],
      ask: '問：客人進門到離開，依序經過哪些人？有沒有固定由店長分派諮詢師？',
      map: { to: 'manual', note: '系統沒有「指派／接手」步驟；有固定動線或分派需求要記下來評估' } },
    { id: 'flow_consult', section: 'flows', type: 'flow',
      label: '③ 諮詢與開單',
      steps: [
        { who: '諮詢師', do: '寫諮詢紀錄、建議療程' },
        { who: '諮詢師、美容師', do: '開銷售單，選銷售人員、預收款折抵，按「送單給櫃台」' },
        { who: '櫃台', do: '收到單直接結帳；櫃台自己也能開單並結帳' },
      ],
      adjust: ['哪些職位可以開銷售單、改價', '櫃台開單時，銷售人員要不要先帶客人的主責諮詢師'],
      ask: '問：誰跟客人談價錢？誰開單？醫師會不會直接開單？折扣誰可以給？',
      map: { to: 'manual', note: '權限表（開銷售單、改價／折扣）；銷售人員預設在「收款與單據」那頁已問' } },
    { id: 'flow_checkout', section: 'flows', type: 'flow',
      label: '④ 結帳、收據發票、折扣、退費',
      steps: [
        { who: '櫃台', do: '在結帳中心收款：最多三種付款方式、開收據或發票、分配業績' },
        { who: '店長以上', do: '折扣超過門檻時在簽核中心核准' },
        { who: '櫃台', do: '客人要退費先送申請' },
        { who: '店長、行政、業主', do: '核准退費；業績自動扣回，有發票的自動開折讓' },
      ],
      adjust: ['付款方式、刷卡手續費、折扣要不要核准與門檻（後面「收款與單據」那頁會細問）', '退費怎麼扣業績（「人事與薪資」那頁會問）'],
      ask: '問：一天大概幾筆結帳？客人常用哪些付款？打折要誰同意？退費多久一次、誰決定？',
      map: { to: 'manual', note: '付款、折扣在「收款與單據」、退費扣業績在「人事與薪資」那頁已問；不一樣的核准層級記進需求追蹤' } },
    { id: 'flow_treatment', section: 'flows', type: 'flow',
      label: '⑤ 療程執行與耗材',
      steps: [
        { who: '諮詢師、美容師、櫃台', do: '開執行單（扣客人的套票堂數），選執行醫師' },
        { who: '開單的人', do: '確認這次用了哪些耗材，送出就扣庫存' },
        { who: '護理師、美容師', do: '登記手技費' },
        { who: '護理師', do: '下班前核對當天的執行單和用量' },
        { who: '會計或店長', do: '核對手技費後才進薪資' },
      ],
      adjust: ['要不要扣庫存（療程耗材、零售商品分開設，「庫存」那頁會問）', '手技費要不要核對才進薪資（「人事與薪資」那頁會問）', '每個療程用哪些耗材、手技費多少（導入時照你們的價目表建）'],
      ask: '問：做完療程誰負責記錄做了什麼、用了多少？耗材現在有沒有在點？手技費怎麼算？',
      map: { to: 'manual', note: '扣庫存開關在「庫存」、手技費核對在「人事與薪資」那頁已問；療程耗材、手技費費率導入時照價目表建' } },
    { id: 'flow_records', section: 'flows', type: 'flow',
      label: '⑥ 病歷、照片、同意書',
      steps: [
        { who: '醫師', do: '看病歷警示、寫診斷（可存自己的範本）' },
        { who: '醫師、護理師、諮詢師、美容師', do: '拍術前術後照片' },
        { who: '櫃台、諮詢師', do: '請客人用手機簽同意書，或標記紙本已簽並拍照' },
      ],
      adjust: ['同意書內容、哪些療程要簽、什麼時候簽（建檔、報到、結帳、做療程前）', '沒簽要不要擋住流程'],
      ask: '問：同意書現在是紙本還是電子？誰負責請客人簽？沒簽能不能先做？照片誰拍、存在哪？',
      map: { to: 'manual', note: '簽署設定（文件、觸發時機、品項、要不要擋）導入時照答案設；病歷權限只開給醫事人員（固定）' } },
    { id: 'consent_block', section: 'flows', type: 'select',
      options: [{ value: 'remind', label: '沒簽只提醒，不擋' }, { value: 'block', label: '沒簽不能結帳或做療程' }, { value: 'paper', label: '我們用紙本，系統只記「已簽」' }, { value: 'none', label: '目前沒有在簽' }],
      label: '同意書沒簽，系統要怎麼處理？',
      ask: '問：有沒有發生過忘了簽就做了？希望系統擋住，還是提醒就好？',
      map: { to: 'manual', note: '簽署設定：文件、觸發時機、哪些品項、沒簽要不要擋；同意書範本請診所提供' } },
    { id: 'flow_perf', section: 'flows', type: 'flow',
      label: '⑦ 業績、抽成、醫師費、獎金',
      steps: [
        { who: '櫃台', do: '結帳時分配業績給共同服務的人' },
        { who: '系統', do: '照獎金規則算諮詢師、美容師獎金；醫師費照執行醫師和品項比例算' },
        { who: '行政會計', do: '加發額外獎金，月底鎖定薪資月份' },
      ],
      adjust: ['獎金級距、團體獎金、醫師費算法（後面「人事與薪資」那頁會細問）', '業績目標、諮詢師轉介怎麼拆業績'],
      ask: '問：業績照收款日還是開單日算？兩個人一起服務怎麼分？醫師費怎麼算？現在誰在算、花多久？',
      map: { to: 'manual', note: '獎金、醫師費在「人事與薪資」那頁已問；業績計算日期是系統固定（收款日），不一樣要記下來' } },
    { id: 'flow_accounting', section: 'flows', type: 'flow',
      label: '⑧ 會計、對帳、月結',
      steps: [
        { who: '櫃台', do: '下班結帳點現金，對帳單送店長和行政' },
        { who: '員工', do: '拍照送請款' },
        { who: '會計／業主', do: '小額會計核准、大額業主或店長核准，撥款時自動記傳票' },
        { who: '會計', do: '月底在月結中心檢核、對帳、關帳；401 試算' },
      ],
      adjust: ['零用金分類（「人事與薪資」那頁會問）', '會計科目照你們的會計師習慣建', '哪些職位能看損益表、關帳'],
      ask: '問：帳是自己做還是外包會計師？請款多少錢以上要老闆簽？每個月幾號要關帳？',
      map: { to: 'manual', note: '零用金在「人事與薪資」那頁已問；會計科目導入時跟診所的會計師對；請款核准層級不一樣要記進需求追蹤' } },
    { id: 'approvals_note', section: 'flows', type: 'textarea', maxLength: 600,
      label: '需要主管同意的事，你們是誰同意？',
      help: '例：打 8 折以下要院長同意；退費一律院長；請款 5,000 以上老闆簽；請假店長核。沒有規定也可以寫「沒有」。',
      ask: '一件一件問：打折、退費、請款、請假、加班，各是誰同意？有沒有金額門檻？',
      map: { to: 'manual', note: '對照系統預設（折扣門檻在收款與單據、退費店長以上、請款 2 萬分層、請假店長），不一樣的進需求追蹤逐條處理' } },
    { id: 'flow_hr', section: 'flows', type: 'flow',
      label: '⑨ 排班、打卡、請假、薪資',
      steps: [
        { who: '員工', do: '自己排下個月的班；店長可以直接改' },
        { who: '櫃台', do: '排醫師診表' },
        { who: '員工', do: '手機打卡（可要求在診所範圍內）、送請假、加班' },
        { who: '店長', do: '核准請假和加班（加班換補休）' },
        { who: '行政會計', do: '月底算薪資、發薪資單' },
      ],
      adjust: ['打卡定位、遲到寬限、假別規則（後面「人事與薪資」那頁會細問）'],
      ask: '問：班是店長排還是員工自己排？請假誰核准？加班給錢還是補休？薪資誰算？',
      map: { to: 'manual', note: '加班目前一律換補休（固定）；排班方式、核准人不一樣要記進需求追蹤' } },
    { id: 'schedule_owner', section: 'flows', type: 'select',
      options: [{ value: 'self', label: '員工自己排，店長調整（系統預設）' }, { value: 'manager', label: '店長排好公布，員工不自己排' }, { value: 'mix', label: '都有（例：正職店長排、兼職自己填）' }],
      label: '每個月的班表是誰排？',
      ask: '問：下個月的班什麼時候排好？誰排？員工可以自己換班嗎？',
      map: { to: 'manual', note: '排班中心；員工不自排的話導入時確認權限與做法' } },
    { id: 'flow_crm', section: 'flows', type: 'flow',
      label: '⑩ 客人提醒與回訪',
      steps: [
        { who: '櫃台', do: '前一天送 LINE 提醒明天的預約，或打電話後按「已電話提醒」' },
        { who: '諮詢師', do: '在客戶提醒看自己客人的術後關心、回來提醒、久未到店' },
        { who: '系統', do: '自動送看診前提醒、療程後關懷、滿意度問卷' },
        { who: '店長以上', do: 'LINE 群發活動訊息' },
      ],
      adjust: ['每種 LINE 訊息要不要自動發、內容、時段（後面「營業與預約」那頁會細問）', '哪些職位看得到客戶提醒'],
      ask: '問：誰負責提醒客人回診？術後幾天要關心？現在用 LINE 官方帳號嗎？',
      map: { to: 'manual', note: 'LINE 訊息在「營業與預約」那頁已問；客戶提醒開給哪些職位走權限表' } },
    // ── 基本資料 ──
    { id: 'reminder_owner', section: 'flows', type: 'multi',
      options: [{ value: 'REC', label: '櫃台' }, { value: 'CSL', label: '諮詢師' }, { value: 'BCN', label: '美容師' }, { value: 'NUR', label: '護理師' }, { value: 'MGR', label: '店長' }],
      label: '提醒客人回診、術後關心，主要是誰負責？',
      help: '可以複選。系統預設櫃台、諮詢師、店長看得到客戶提醒。',
      ask: '問：客人做完療程，誰會再聯絡他？用 LINE 還是電話？',
      map: { to: 'manual', note: '權限表「客戶提醒」開給這些職位；諮詢師只看自己主責的客人（固定）' } },
    { id: 'clinic_name', section: 'basic', type: 'text', required: true, safe: true, maxLength: 40,
      label: '診所全名', help: '招牌上的名稱，系統標題、收據都會用到。例：好日子醫美診所',
      map: { to: 'clinic_json', key: 'name' } },
    { id: 'clinic_short', section: 'basic', type: 'text', required: true, safe: true, maxLength: 10,
      label: '簡稱', help: '2～6 個字，手機畫面上方、收據抬頭的「簡稱」用。例：好日子',
      map: { to: 'clinic_json', key: 'shortName', note: '同時當第一家法人的簡稱' } },
    { id: 'clinic_en', section: 'basic', type: 'text', safe: true, maxLength: 60, pattern: 'latin',
      label: '英文名稱（選填）', help: '手機桌面圖示、英文頁面用。沒有就用中文名稱。',
      map: { to: 'clinic_json', key: 'englishName' } },
    { id: 'theme_color', section: 'basic', type: 'color', required: true, default: '#3E7C78',
      label: '品牌主色', help: '按鈕、標題用的顏色。建議選中等深度的顏色，太淺的字會看不清楚。其他深淺會自動配好。',
      map: { to: 'clinic_json', key: 'theme' } },
    { id: 'theme_surface', section: 'basic', type: 'color', default: '#FFFFFF',
      label: '彈窗底色（選填）', help: '確認視窗、提示框的底色。一般用白色；品牌色系偏暖的可以選很淡的米白。太深字會看不清楚。',
      map: { to: 'clinic_json', key: 'theme.surface' } },
    { id: 'logo_file', section: 'basic', type: 'select', required: true, default: 'send',
      label: 'Logo', help: '手機桌面圖示和系統左上角用。',
      options: [{ value: 'send', label: '有，會另外寄檔案給你們（PNG 或 SVG，最好是正方形）' }, { value: 'make', label: '沒有，先用診所名稱做一個文字圖示' }],
      map: { to: 'manual', note: '放到 clinics/<代號>/public/icons/；沒有就跑 node scripts/make-icons.js --clinic <代號>' } },
    { id: 'clinic_address', section: 'basic', type: 'text', maxLength: 200, safe: true,
      label: '診所地址', help: '客人看得到（預約頁、收據）。', map: { to: 'setting', key: 'clinic_profile', path: 'address' } },
    { id: 'clinic_phone', section: 'basic', type: 'text', pattern: 'phone',
      label: '診所電話', help: '例：02-2345-6789', map: { to: 'setting', key: 'clinic_profile', path: 'phone' } },
    { id: 'clinic_email', section: 'basic', type: 'text', pattern: 'email',
      label: '對外聯絡 Email（選填）', help: '客人看得到。', map: { to: 'setting', key: 'clinic_profile', path: 'email' } },
    { id: 'customer_no_prefix', section: 'basic', type: 'text', pattern: 'prefix',
      label: '客人編號開頭的英文字母（選填）', help: '1～4 個大寫英文字母。例：填 A，新客人的編號就是 A 開頭；新增品項沒填代碼時，自動產生的代碼也用這個開頭。沒填用系統預設。',
      map: { to: 'setting', key: 'customer_no_prefix', path: 'prefix', pending: '0032' } },

    // ── 營業與預約 ──
    { id: 'business_hours', section: 'booking', type: 'time-table', required: true, default: DEFAULT_HOURS,
      label: '營業時間', help: '每一天各自設定開門、關門時間，或勾「公休」。排班、線上預約、出勤都照這個。臨時休診之後在系統裡另外設。',
      map: { to: 'setting', key: 'business_hours', note: '有版本與生效日（套用那天起生效）' } },
    { id: 'booking_slot_minutes', section: 'booking', type: 'select', required: true, default: '30',
      label: '線上預約每一格多久', help: '客人在預約頁上看到的時段間隔。',
      options: [{ value: '15', label: '15 分鐘' }, { value: '30', label: '30 分鐘' }, { value: '60', label: '1 小時' }],
      map: { to: 'setting', key: 'booking_config', path: 'slot_minutes' } },
    { id: 'booking_public_capacity', section: 'booking', type: 'number', required: true, default: 2, min: 1, max: 20, unit: '位',
      label: '同一個時段，線上最多接幾位客人', help: '超過就不能再線上預約那一格（櫃台還是可以排）。',
      map: { to: 'setting', key: 'booking_config', path: 'public_capacity' } },
    { id: 'booking_ask_visit_kind', section: 'booking', type: 'bool', default: false,
      label: '線上預約要不要問客人「之前來過診所嗎？」', help: '打開後客人預約時要選「第一次來」或「來過了」，選的會寫在預約備註最前面，櫃台在預約表一眼看得到。之後在系統裡也能改。',
      map: { to: 'setting', key: 'booking_config', path: 'ask_visit_kind' } },
    { id: 'referral_sources', section: 'booking', type: 'list', required: true, itemMax: 20,
      default: ['官網', 'Google', 'Messenger／IG 私訊', 'LINE@', '路過', '電話'],
      label: '客人「從哪裡知道我們」的選項', help: '一行一個（每個最多 20 字）。建檔、預約時讓客人或櫃台選，之後可以看來源報表。「親友介紹」「醫師指名」「自助預約」「其他」系統一定會有，不用寫。之後在系統裡也能改。',
      map: { to: 'setting', key: 'referral_sources', pending: '0032' } },
    { id: 'quick_booking_reply', section: 'booking', type: 'textarea', maxLength: 300,
      label: '客人私訊約來診所參觀／諮詢時，回覆的話（選填）', help: '從 Facebook／IG 私訊快速預約後，一鍵回給客人的文字。可以用 {name}（姓名）{date}（日期）{time}（時間）。例：{name} 您好，已幫您預約 {date} {time} 來診所諮詢，到診請攜帶證件。沒填用系統預設。',
      map: { to: 'setting', key: 'quick_booking_texts', path: 'visit_reply', pending: '0032' } },
    // 0083（業主 2026-11-18）：LINE 自動訊息——都在「LINE 自動訊息」頁設定（只能經 set_line_auto_config 改），問卷先問方向
    { id: 'line_reminder_enabled', section: 'booking', type: 'bool', default: false,
      label: '要不要在看診前用 LINE 自動提醒客人', help: '客人要先綁 LINE（LINE 會員專區）。沒綁的會列給櫃台打電話。提醒下面有按鈕讓客人回「會準時到」或改時間。',
      map: { to: 'manual', note: 'LINE 自動訊息 → 看診前提醒的開關（line_auto_messages.reminder.enabled，0083）' } },
    { id: 'line_reminder_when', section: 'booking', type: 'select', default: '1-18:00',
      options: [{ value: '1-18:00', label: '前一天 18:00（預設）' }, { value: '1-12:00', label: '前一天 12:00' }, { value: '2-18:00', label: '前兩天 18:00' }, { value: '0-09:00', label: '當天 09:00' }],
      label: '提醒什麼時候發', help: '之後也可以在 LINE 自動訊息頁改成任何天數、時間。',
      map: { to: 'manual', note: 'LINE 自動訊息 → 看診前提醒「什麼時候發」（reminder.days_before、send_time，0083）' } },
    { id: 'line_reschedule_mode', section: 'booking', type: 'select', default: 'counter',
      options: [{ value: 'counter', label: '請櫃台聯絡（預設）' }, { value: 'self', label: '客人自己在 LINE 改時間' }, { value: 'both', label: '兩個都給，客人自己選' }],
      label: '客人收到提醒、想改時間時', help: '自己改＝挑線上預約還開放的時段，改好通知櫃台；可以設每筆最多改幾次、預約前幾小時內不能改。',
      map: { to: 'manual', note: 'LINE 自動訊息 → 看診前提醒「客人要改時間時」（reminder.reschedule_mode、self_max、self_lead_hours，0083）' } },
    { id: 'line_aftercare_rules', section: 'booking', type: 'textarea', maxLength: 500,
      label: '療程做完後想自動發哪些 LINE（選填）', help: '例：「肉毒做完第 1 天問候」「皮秒 30 天後提醒回來」「保養療程 90 天後提醒回補」。回補提醒只會發給同意收行銷訊息的客人。',
      map: { to: 'manual', note: 'LINE 自動訊息 → 療程後關懷的規則表（line_auto_messages.aftercare，0084）' } },
    // 修正同步第 13 次：人工確認才送的客戶提醒（原療程追蹤；規則一樣在療程後關懷，送法選「人工確認才送」）
    { id: 'line_followup_manual', section: 'booking', type: 'textarea', maxLength: 500,
      label: '療程做完後，哪些要「看過再決定」才傳的追蹤（選填）', help: '例：「肉毒 90～150 天提醒回來」「雷射做完 3～7 天問候」。這些不會自動發，會列在「客戶提醒」名單，櫃台或諮詢師看過、可以改內容再送，沒綁 LINE 的打電話。',
      map: { to: 'manual', note: 'LINE 自動訊息 → 療程後關懷的規則表，送法選「人工確認才送」（line_auto_messages.aftercare.rules[].mode＝manual、days_until，修正同步第 13 次）' } },
    // 修正同步第 15 次：久未到店（還有療程沒用完、很久沒來）—— 規則在療程後關懷按「＋ 加一條久未到店」，只能人工確認才送
    { id: 'line_followup_idle', section: 'booking', type: 'textarea', maxLength: 500,
      label: '還有療程沒用完、很久沒來的客人，要不要列名單提醒（選填）', help: '例：「雷射類 120 天沒來就列出來」「只傳給同意收行銷訊息的客人」。不會自動發，會列在「客戶提醒 → 久未到店」，櫃台或諮詢師看過再送，沒綁 LINE 的打電話。',
      map: { to: 'manual', note: 'LINE 自動訊息 → 療程後關懷「＋ 加一條久未到店」（line_auto_messages.aftercare.rules[].kind＝idle、days_after、days_until、consent_only、groups，修正同步第 15 次）' } },
    { id: 'line_feedback_auto', section: 'booking', type: 'bool', default: false,
      label: '離店後要不要自動用 LINE 發滿意度問卷', help: '離店後幾分鐘發照「客戶滿意度」的設定；同一位客人 30 天內只問一次（可以改）。',
      map: { to: 'manual', note: 'LINE 自動訊息 → 滿意度問卷的開關（line_auto_messages.feedback，0084）' } },
    { id: 'line_broadcast', section: 'booking', type: 'bool', default: false,
      label: '要不要用 LINE 群發（例：篩出 3 個月沒來的客人發活動）', help: '只會發給綁 LINE、同意收行銷訊息的客人。誰可以發在權限設定調（預設業主、系統管理、店長）。',
      map: { to: 'manual', note: 'LINE 自動訊息 → 群發的開關（line_auto_messages.broadcast，0086）' } },
    { id: 'auto_tag_rules', section: 'booking', type: 'textarea', maxLength: 500,
      label: '想自動幫客人貼哪些標籤（選填）', help: '例：「半年沒來＝沉睡客」「累計消費 10 萬以上＝高消費」「做過肉毒＝肉毒客」。每天自動更新，LINE 群發可以直接用。',
      map: { to: 'manual', note: '設定 → 自動標籤（auto_tag_rules，0088）' } },
    { id: 'line_richmenu', section: 'booking', type: 'select', default: '4',
      options: [{ value: '4', label: '4 格：線上預約、我的預約、診所官網、聯絡我們（預設）' }, { value: '6', label: '6 格：再加交通位置、最新活動' }, { value: 'none', label: '不用，我們自己在 LINE 後台做' }],
      label: 'LINE 官方帳號下面那排選單', help: '系統可以幫你一鍵做好並套用；每一格的文字、連到哪裡之後都能改，也可以上傳自己設計的圖。',
      map: { to: 'manual', note: '對外串接 → LINE 圖文選單（line_richmenu，0091）' } },
    { id: 'line_monthly_limit', section: 'booking', type: 'number', default: 200, min: 0, max: 1000000, unit: '則',
      label: 'LINE 官方帳號每月可以發幾則', help: '照診所 LINE 官方帳號的方案填（免費方案 200 則）。到上限系統就停發，不會超額扣錢。',
      map: { to: 'manual', note: 'LINE 自動訊息 → 共用設定「每月最多發幾則」（common.monthly_limit，0083）' } },
    // 修正同步第 13 次：報到、結帳完成時提醒還沒綁 LINE 的客人（櫃台畫面的提醒，不發 LINE）
    { id: 'line_bind_nudge', section: 'booking', type: 'bool', default: true,
      label: '客人報到、結帳時，還沒綁 LINE 要不要提醒櫃台', help: '櫃台畫面右上角跳提醒、結帳完成視窗多一塊，可以出 QR 給客人掃或複製綁定連結傳給客人。只是畫面上的提醒，不會發 LINE。',
      map: { to: 'manual', note: 'LINE 自動訊息 → 共用設定「報到、結帳時提醒綁 LINE」（line_auto_messages.bind_nudge.enabled，修正同步第 13 次）' } },
    { id: 'onboarding_required', section: 'booking', type: 'multi', default: ['gender', 'birthday', 'id_masked', 'address'],
      options: ONBOARDING_FIELDS,
      label: '客人建檔時，哪些資料一定要填', help: '姓名、手機一定要填（不用勾）。沒填齊的客人會被標「未完成建檔」提醒補資料。',
      map: { to: 'setting', key: 'onboarding_policy', path: 'required', note: '套用後立刻重新檢查所有客人' } },
    { id: 'show_preferred_doctor', section: 'booking', type: 'select', default: 'on',
      label: '新增客戶要不要有「指定醫師（選填）」一格', help: '客人指定要看哪位醫師就選起來，存在客戶卡上（跟「怎麼認識本院」分開）。只有一位醫師、或不需要的診所可以不要。',
      options: [{ value: 'on', label: '要' }, { value: 'off', label: '不要' }],
      map: { to: 'setting', key: 'onboarding_policy', path: 'show_preferred_doctor', pending: '0105', note: '系統管理 → 設定 → 建檔欄位也能改' } },
    { id: 'feedback_google_url', section: 'booking', type: 'text', pattern: 'url',
      label: 'Google 評論網址（選填）', help: '療程後的滿意度問卷，給高分的客人會引導去這裡留評論。在 Google 商家後台按「索取更多評論」可以拿到。',
      map: { to: 'setting', key: 'feedback_config', path: 'google_url' } },
    { id: 'emergency_hospitals', section: 'booking', type: 'list', listFields: ['醫院名稱', '電話', '地址'],
      label: '附近的急救後送醫院（選填）', help: '一行一家，用「｜」分開：醫院名稱｜電話｜地址。例：市立醫院｜02-2345-6789｜○○路 1 號。發生緊急狀況時員工畫面會顯示。',
      map: { to: 'setup', key: 'emergency_hospitals' } },

    // ── 收款與單據 ──
    { id: 'entity_name', section: 'payment', type: 'text', safe: true, maxLength: 100,
      label: '收據上的機構名稱（跟診所全名一樣可以不填）', help: '衛生局登記的名稱，例：好日子診所。',
      map: { to: 'setup', key: 'legal_entity', path: 'name_zh' } },
    { id: 'entity_tax_id', section: 'payment', type: 'text', pattern: 'taxid',
      label: '統一編號（選填）', help: '8 碼數字。', map: { to: 'setup', key: 'legal_entity', path: 'tax_id' } },
    { id: 'doc_kind', section: 'payment', type: 'select', required: true, default: 'medical_receipt',
      label: '結帳時開什麼單', help: '系統會依這個預設開單；個別品項的例外（例如保養品要開發票）之後在系統裡設定。系統只記錄單據號碼，不會幫你開立電子發票（沒有串接發票平台）。',
      options: [{ value: 'medical_receipt', label: '醫療收據' }, { value: 'e_invoice', label: '統一發票（要繳營業稅 5%）' }, { value: 'none', label: '都不開' }],
      map: { to: 'setup', key: 'legal_entity', path: 'doc_kind' } },
    { id: 'second_entity', section: 'payment', type: 'textarea', maxLength: 1000,
      label: '有沒有第二個統編？（選填）', help: '例：另外開公司賣保養品、開發票。請寫：公司名稱、統編、哪些品項歸它、開什麼單。沒有就空白。',
      map: { to: 'manual', note: '系統管理 → 設定 → 法人與科目：新增法人、設「用途」；品項例外到單據開立規則（document_issue_rules）' } },
    { id: 'payment_methods', section: 'payment', type: 'multi', required: true, default: ['cash', 'credit_card', 'transfer'],
      options: [{ value: 'cash', label: '現金' }, { value: 'credit_card', label: '信用卡' }, { value: 'transfer', label: '轉帳／匯款' },
        { value: 'linepay', label: 'LINE Pay' }, { value: 'installment', label: '分期付款（透過分期業者）' }],
      label: '結帳收哪些付款方式', help: '櫃台結帳時只會出現勾選的。',
      map: { to: 'setting', key: 'payment_methods' } },
    { id: 'card_fee_bank_pct', section: 'payment', type: 'number', default: 0, min: 0, max: 20, step: 0.01, unit: '%',
      showIf: { id: 'payment_methods', has: 'credit_card' },
      label: '刷卡機（銀行）收你的手續費', help: '例：2.2。用來算實收金額和手續費支出。不知道可以先填 0，之後再改。',
      map: { to: 'setting', key: 'card_fee_rates', path: 'credit_card.bank' } },
    { id: 'card_fee_customer_pct', section: 'payment', type: 'number', default: 0, min: 0, max: 20, step: 0.01, unit: '%',
      showIf: { id: 'payment_methods', has: 'credit_card' },
      label: '刷卡要不要跟客人加收手續費？加收幾 %', help: '0＝不加收（客人刷多少就是多少）。',
      map: { to: 'setting', key: 'card_fee_rates', path: 'credit_card.customer' } },
    { id: 'installment_vendors', section: 'payment', type: 'list', listFields: ['業者名稱', '跟客人加收 %', '業者收你 %'], listNumeric: [1, 2],
      showIf: { id: 'payment_methods', has: 'installment' },
      label: '合作的分期業者', help: '一行一家，用「｜」分開：業者名稱｜跟客人加收 %｜業者收你 %。例：○○分期｜0｜3.5',
      map: { to: 'setting', key: 'card_fee_rates', path: 'installment_vendors' } },
    { id: 'price_approval_mode', section: 'payment', type: 'select', required: true, default: 'approve',
      label: '櫃台打折、改價要不要主管核准', help: '',
      options: [{ value: 'off', label: '不用核准' }, { value: 'approve', label: '折太多要店長或業主核准才能結帳' }, { value: 'record', label: '不擋，只留紀錄給主管看' }],
      map: { to: 'setting', key: 'price_approval', path: 'mode' } },
    { id: 'price_approval_floor', section: 'payment', type: 'number', default: 80, min: 1, max: 100, unit: '%',
      showIf: { id: 'price_approval_mode', in: ['approve', 'record'] },
      label: '低於幾折算「折太多」', help: '例：80＝任何一項打到 8 折以下就要核准／留紀錄。之後在系統裡還能加「少收超過多少錢」的條件。',
      map: { to: 'setting', key: 'price_approval', path: 'percent_rule.floor' } },
    { id: 'receipt_manual_no', section: 'payment', type: 'bool', default: false,
      label: '會不會開手寫的紙本收據，要在系統裡登記收據號碼？', help: '開了以後結帳時可以填紙本收據號碼，月底可以對號碼。',
      map: { to: 'setting', key: 'receipt_manual_no', path: 'enabled' } },
    { id: 'cash_count', section: 'payment', type: 'bool', default: true,
      label: '櫃檯下班、會計收現金時，要不要記「實際點到多少」？', help: '選填，不填照樣能下班。開了系統會自動算跟帳上差多少，營收卡每天看得到點鈔結果。',
      map: { to: 'setting', key: 'cash_count', path: 'enabled' } },
    // 修正同步第 8 次（0102）：殘值置換怎麼算（結帳設定「殘值置換」）
    { id: 'swap_rule', section: 'payment', type: 'select', default: 'current',
      label: '客人拿舊套票剩下的次數換別的療程時，舊套票算多少錢？',
      help: '例：4 次 6,999 用了 1 次、剩 3 次（殘值 5,249），這次換 2 次。照剩下的殘值算＝5,249 × 2 ÷ 3 ＝ 3,499，可以再打折；照實付的比例算＝6,999 × 2 ÷ 4 ＝ 3,500，不能再打折、可以小額加價（上限之後在系統裡調）。',
      options: [{ value: 'current', label: '照剩下的殘值算（可以再打折）' }, { value: 'paid_ratio', label: '照客人實付的比例算（不能再打折）' }],
      map: { to: 'setting', key: 'swap_rule', path: 'rule' } },
    // 修正同步第 13 次：開單設定（結帳設定「開單」）
    { id: 'staff_auto_welfare', section: 'payment', type: 'bool', default: true,
      label: '員工來買東西時，品項要不要自動標「員福」（員工福利價）？', help: '客戶卡有設員工身分、而且那天在職才會標；哪一項不是員福，開單時可以逐項取消。',
      map: { to: 'setting', key: 'order_entry_policy', path: 'staff_auto_welfare' } },
    { id: 'seller_primary_fallback', section: 'payment', type: 'bool', default: true,
      label: '櫃台、店長幫客人開單時，銷售人員要不要先帶客人的主責諮詢師？', help: '客人今天有預約的諮詢師就先帶那位；諮詢師自己開單照樣先帶自己。不帶＝要自己選是誰賣的。',
      map: { to: 'setting', key: 'order_entry_policy', path: 'seller_primary_fallback' } },
    { id: 'cash_handover_days', section: 'payment', type: 'number', default: 0, min: 0, max: 90, unit: '天',
      label: '櫃檯的現金最多放幾天就要交給會計？（0＝不管，不提醒）', help: '例：3＝最早那天的錢放超過 3 天，營收卡就標紅提醒。0＝櫃檯幾天交一次都可以，不標紅。之後在系統裡還能加「累積超過多少錢」。',
      map: { to: 'setting', key: 'cash_handover_limit', path: 'days' } },

    // ── 人事與薪資 ──
    { id: 'referral_bonus_pct', section: 'staff', type: 'number', default: 0, min: 0, max: 50, step: 0.1, unit: '%',
      label: '員工介紹親友來消費，給員工幾 % 獎金', help: '0＝沒有這個獎金。例：5＝親友消費金額的 5%。',
      map: { to: 'setting', key: 'referral_policy', path: 'rate', note: '有版本與生效日' } },
    { id: 'rec_bonus_pct', section: 'staff', type: 'number', default: 0, min: 0, max: 50, step: 0.1, unit: '%',
      label: '櫃台接待新客第一次消費，給櫃台幾 % 獎金', help: '0＝沒有這個獎金。',
      map: { to: 'setting', key: 'rec_first_purchase_bonus', path: 'rate', note: '有版本與生效日' } },
    { id: 'late_grace_min', section: 'staff', type: 'number', default: 5, min: 0, max: 60, unit: '分鐘',
      label: '上班遲到（下班早退）幾分鐘內不算', help: '例：5＝晚 5 分鐘內打卡不算遲到、提早 5 分鐘內下班不算早退。',
      map: { to: 'setting', key: 'attendance_policy', path: 'late_grace_min', pending: '0032', note: '有版本與生效日；早退也照這個寬限' } },
    { id: 'probation_months', section: 'staff', type: 'number', default: 3, min: 0, max: 12, unit: '個月',
      label: '新人試用期幾個月', help: '0＝沒有試用期。試用期間的獎金規則照系統設定。',
      map: { to: 'setting', key: 'probation_policy', path: 'months', pending: '0032', note: '有版本與生效日' } },
    { id: 'leave_partial_unit', section: 'staff', type: 'select', default: '',
      label: '請假不足一天，扣薪怎麼算時間', help: '例：請 1 小時 37 分。照實際時間＝就算 1 小時 37 分；以半小時為單位、不足捨去＝算 1.5 小時。',
      options: [{ value: '', label: '照實際時間（到分鐘）' }, { value: '30', label: '以半小時為單位，不足半小時不算' }, { value: '60', label: '以 1 小時為單位，不足 1 小時不算' }, { value: 'half_day', label: '以半天為單位，不足半天不算' }],
      map: { to: 'setting', key: 'leave_policy', path: 'partial_unit', pending: '0039', note: '請假扣薪、全勤扣款都照這個；「不足一個單位算一個」在系統的請假規則裡改' } },
    { id: 'leave_mix', section: 'staff', type: 'select', default: 'off',
      label: '員工一張假單可不可以混用多種假', help: '例：同一天請 4 小時，補休只剩 2 小時 → 補休 2 小時＋特休 2 小時。分配的單位照上一題「請假不足一天」。',
      options: [{ value: 'off', label: '不可以（一張假單一種假）' }, { value: 'on', label: '可以' }],
      map: { to: 'setting', key: 'leave_policy', path: 'mix_enabled', pending: '0101', note: '系統裡在「假別額度設定 → 規則」也能改' } },
    // 修正同步第 13 次：請假扣薪、颱風假、雙倍薪資日的「1 天工資」怎麼算
    { id: 'daily_wage_basis', section: 'staff', type: 'select', default: 'full',
      label: '請假扣薪、颱風假、雙倍薪資日的「1 天工資」怎麼算', help: '例：月薪 30,000、主管加給 3,000、全勤 2,000。含加給全勤＝（30,000＋3,000＋2,000）÷ 30＝1,167；只算月薪＝30,000 ÷ 30＝1,000。請假時全勤那一份照舊由「全勤扣款」扣，不會扣兩次。',
      options: [{ value: 'full', label: '（月薪＋主管加給＋年資加級＋全勤）÷ 30（預設）' }, { value: 'base', label: '只算月薪 ÷ 30' }],
      map: { to: 'setting', key: 'leave_policy', path: 'daily_wage_basis', pending: 'sync13_pay', note: '系統裡在「假別額度設定 → 規則」也能改（寫稽核）' } },
    // 業主 2026-12-14 演練修正：投保薪資含不含主管加給、年資加級
    { id: 'insured_wage_basis', section: 'staff', type: 'select', default: 'full',
      label: '勞保、健保、勞退的投保薪資，要不要含主管加給、年資加級', help: '例：月薪 42,000、主管加給 3,000。含＝照 45,000 找級距（45,800）；不含＝照 42,000。主管加給、年資加級是每月固定發的經常性給與，依法要算進投保薪資。員工卡有填投保薪資的照填的。',
      options: [{ value: 'full', label: '含（預設）' }, { value: 'base', label: '不含' }],
      map: { to: 'manual', note: '薪資費率設定 payroll_settings.insured_wage_basis（full／base；insured_wage_from 從哪個月起）' } },
    { id: 'sick_attendance', section: 'staff', type: 'select', default: 'prorate',
      label: '員工請普通病假，全勤獎金扣不扣', help: '病假本身扣不扣薪照勞基法（半薪），這題只問全勤獎金。照比例扣：請 1 天扣 全勤 ÷ 30。',
      options: [{ value: 'prorate', label: '照比例扣' }, { value: 'free_days', label: '一年內前 10 天不扣，超過才照比例扣' }, { value: 'none', label: '不扣' }],
      map: { to: 'setting', key: 'leave_policy', path: 'sick_attendance', pending: '0041', note: '「一年內前幾天不扣」的天數在系統的請假規則裡改（預設 10 天）' } },
    { id: 'clock_location', section: 'staff', type: 'text', pattern: 'latlng',
      label: '員工手機打卡：診所位置的座標（選填）', help: '在 Google 地圖對著診所按右鍵，點最上面那串數字就會複製，例：25.04776, 121.51706。有填才會檢查員工是不是在診所附近打卡（150 公尺內）。',
      map: { to: 'setting', key: 'clock_geo', path: 'lat,lng', pending: '0032', note: '可打卡範圍預設 150 公尺，系統裡可改' } },
    { id: 'bonus_consultant', section: 'staff', type: 'textarea', maxLength: 2000,
      label: '諮詢師的個人獎金怎麼算', help: '照你們現在的做法寫，例：個人業績 30 萬以下 3%、30～60 萬 5%…；療程、產品分開的也寫出來。',
      map: { to: 'manual', note: MANUAL_BONUS_RULES } },
    { id: 'bonus_beautician', section: 'staff', type: 'textarea', maxLength: 2000,
      label: '美容師（美療）的獎金怎麼算', help: '例：每做一次療程固定給多少（手技費）、賣產品抽幾 %。',
      map: { to: 'manual', note: MANUAL_BONUS_RULES + '；手技費在「手技費」品項設定' } },
    { id: 'doc_cost_deduct', section: 'staff', type: 'select', default: 'deduct',
      label: '醫師手術費、客介獎金要不要先扣手術成本（例：假體）', help: '扣：售價扣掉成本再算 %（成本要在品項填）；不扣：照售價算。個別手術可以另外設，某一張單的成本也可以由會計填。',
      options: [{ value: 'deduct', label: '扣成本' }, { value: 'no', label: '不扣，照售價算' }],
      map: { to: 'setting', key: 'doc_cost_policy', path: 'default_deduct', pending: '0043', note: '療程費率對應頁「手術醫師費扣不扣成本（全院預設）」可改；個別品項在品項設定' } },
    { id: 'staff_rate_extra', section: 'staff', type: 'textarea', maxLength: 2000,
      label: '有沒有人抽成比例跟別人不一樣，或某些品項賣出另外加抽（選填）', help: '例：A 店長客介抽 10%（別人 5%）；美療類品項賣出另外加抽 5%；從幾月開始算。',
      map: { to: 'manual', note: '照人 %：員工卡「抽成設定」（可填從哪個月開始）；加抽：權限表把「加抽設定」設成「可以改」（會計）→ 建群組（綁分類或關鍵字）→ 員工卡填各群組 %' } },
    { id: 'surgery_bonus', section: 'staff', type: 'select', default: 'no',
      label: '護理師跟刀有沒有手術獎金', help: '有：護理師登記自己是刷手或流動，會計確認後進薪資（每台手術金額 × 幾 %，兩位平分）。',
      options: [{ value: 'no', label: '沒有' }, { value: 'yes', label: '有' }],
      map: { to: 'manual', note: '有的話：權限表把「手術獎金」的護理師、會計設成「可以改」→ 手術獎金頁上方設定打開，填比例、PT 算不算人頭、補登期限' } },
    { id: 'insurance_exceptions', section: 'staff', type: 'textarea', maxLength: 1000,
      label: '有沒有人勞健保不在公司投保、或公司幫忙負擔自付額、或勞退提繳比較多（選填）', help: '例：業主在工會投保；A 的健保自付公司全付；B 勞退公司提 8%。',
      map: { to: 'manual', note: '薪資屬性「勞保／健保／勞退」：自動（預設）／扣／不扣、員工自付 %、公司提繳 %（staff_pay_attrs.insurance_opts）；兼職：兼職結算頁的勞退月提繳工資、勞退自提 %（從哪個月起）' } },
    { id: 'pt_techfee_verify', section: 'staff', type: 'select', default: 'off',
      label: '兼職的手技費要不要會計核對過才發', help: '正職的手技費要會計在「手技費核對」勾過才進薪資。兼職的可以一樣要核對，或登記了就算（結算時直接發）。',
      options: [{ value: 'off', label: '不用核對（登記了就算）' }, { value: 'on', label: '要會計核對過才發' }],
      map: { to: 'setting', key: 'part_time_policy', path: 'techfee_need_verify', pending: '0106', note: '系統裡在「兼職排班／結算 → 名單與設定」也能改' } },
    // 業主 2026-12-14 演練修正：兼職上班時數照班表或照實際打卡
    { id: 'pt_hours_source', section: 'staff', type: 'select', default: 'schedule',
      label: '兼職的上班時數怎麼算', help: '照班表：排幾點到幾點就付幾小時，不看打卡。照實際打卡：照上、下班打卡的時間算，沒打卡＝0 小時（沒帳號的兼職由會計在排班頁確認有出勤）；比班表早到、晚走的時間可以選算或不算。',
      options: [{ value: 'schedule', label: '照班表（預設）' }, { value: 'clock', label: '照實際打卡，比班表早到、晚走的不算' }, { value: 'clock_over', label: '照實際打卡，比班表早到、晚走的也照付' }],
      map: { to: 'setting', key: 'part_time_policy', path: 'hours_source', pending: '0106', note: '系統裡在「兼職排班／結算 → 名單與設定 → 兼職時數怎麼算」也能改（set_part_time_hours_source，寫稽核）；照打卡時班表外照不照付存在 clock_over_schedule' } },
    { id: 'double_pay_pt', section: 'staff', type: 'select', default: 'tick',
      label: '雙倍薪資日（例：投票日）兼職算不算', help: '診所設某一天是雙倍薪資日時，正職那天有上班就加發（日薪 ÷ 每日工時 × 時數）。兼職可以要店長／會計勾了才算，或有上班就算。',
      options: [{ value: 'tick', label: '要勾了才算' }, { value: 'auto', label: '有上班就算' }],
      map: { to: 'setting', key: 'double_pay_policy', path: 'part_time_default', pending: '0107', note: '有版本與生效日；加發倍數（預設 1 倍＝雙倍）、一天上限（預設 8 小時）、休息、不算的角色（預設醫師、業主、系統管理）在排班中心 → 雙倍薪資日 → 改規則' } },
    // 修正同步第 12 次（原系統 2026-11-28）：兼職雙倍薪資日的時數照打卡或照那天付薪時數
    { id: 'double_pay_pt_hours', section: 'staff', type: 'select', default: 'clock',
      label: '雙倍薪資日兼職的時數怎麼算', help: '照打卡：照兼職那天打卡的時間（沒打卡照班表），跟正職一樣每段做滿幾小時扣休息。照付薪時數：跟兼職那天日薪同一個時數（例：班表 12:00–16:30＝4.5 小時），扣外出、不扣休息、不看打卡。',
      options: [{ value: 'clock', label: '照打卡（預設）' }, { value: 'paid', label: '照那天付薪時數' }],
      map: { to: 'setting', key: 'double_pay_policy', path: 'part_time_hours', pending: '0108', note: '有版本與生效日；排班中心 → 雙倍薪資日 → 改規則「兼職時數」' } },
    // 修正同步第 12 次（原系統 2026-11-30）：月中離職、當月健保不扣的人，雇主補充保費的投保金額怎麼算
    { id: 'employer_nhi_exit_month', section: 'staff', type: 'select', default: 'full',
      label: '雇主補充保費：月中離職、當月健保不扣的人，投保金額怎麼算（請問會計師）', help: '月中離職的人當月健保由月底所在的單位收，薪資單不扣健保。雇主補充保費（薪資總額超過投保金額的差額 × 費率）裡，他的投保金額可以照薪資單的投保金額算，或照 0 算（當月最後一天不在本單位投保）。',
      options: [{ value: 'full', label: '照薪資單的投保金額（預設）' }, { value: 'zero', label: '照 0 算' }],
      map: { to: 'manual', note: '薪資費率設定「雇主補充保費：月中離職、當月健保不扣的人，投保金額」（payroll_settings.employer_nhi_exit_month：full／zero）' } },
    { id: 'base_zero_roles', section: 'staff', type: 'textarea', maxLength: 300,
      label: '哪些角色可以沒有底薪（月底薪 0）（選填）', help: '預設業主、系統管理可以是 0（通常不在公司領薪）；其他正職月底薪不可以是 0，防止打錯。',
      map: { to: 'manual', note: '薪資費率設定「月底薪可以是 0 的角色」（payroll_settings.base_zero_roles）' } },
    { id: 'daily_work_hours', section: 'staff', type: 'number', default: 8, min: 1, max: 12, unit: '小時',
      label: '正職一天上班算幾小時（扣掉午休）', help: '請假幾小時換成幾天、補休一天幾小時、請假扣薪都照這個。例：9 點到 6 點、午休 1 小時＝8。',
      map: { to: 'manual', note: '薪資費率設定「每日工時」（payroll_settings.daily_work_hours，0082 起請假、補休也照這個）' } },
    { id: 'tax_excl_voluntary', section: 'staff', type: 'select', default: 'yes',
      label: '每月預扣所得稅時，要不要先扣掉員工的勞退自提（請問會計師）', help: '勞退自提依法不算薪資所得；年度扣繳憑單一定要扣掉。每月預扣要不要也先扣掉，各會計師做法不同。',
      options: [{ value: 'yes', label: '先扣掉（建議）' }, { value: 'no', label: '不扣掉（用全月薪資算）' }],
      map: { to: 'manual', note: '薪資費率設定「算所得稅前先扣掉勞退自提」（payroll_settings.tax_excl_voluntary，預設勾）' } },
    { id: 'prepaid_perf_owner', section: 'staff', type: 'select', default: 'order_seller',
      label: '客人用預收款折抵消費時，那段業績算給誰', help: '收預收款的當下不算業績；之後客人用這筆錢消費時才算。可以算給這次消費單的人，或算給當初收預收款的人（先收先用）。',
      options: [{ value: 'order_seller', label: '這次消費單的人（預設）' }, { value: 'prepaid_collector', label: '當初收預收款的人' }],
      map: { to: 'manual', note: '獎金規則頁「客人用預收款折抵消費，那段業績算給誰」（prepaid_perf_policy.credit_to，有生效日）' } },
    { id: 'refund_perf_offset', section: 'staff', type: 'select', default: 'by_item',
      label: '一張單買了好幾樣、只退其中一樣時，業績怎麼扣', help: '例：同一張單買了療程和保養品，只退療程。可以只扣療程的業績（退哪項扣哪項），或照整張單各項金額比例扣（保養品也會被扣一些）。',
      options: [{ value: 'by_item', label: '退哪項扣哪項（預設）' }, { value: 'proportional', label: '照整張單各項金額比例扣' }],
      map: { to: 'manual', note: '業主「退費核准」頁「退費怎麼扣業績」（clinic_settings.refund_policy.perf_offset；只影響之後核准的退費）' } },
    { id: 'petty_cash_cats', section: 'staff', type: 'textarea', maxLength: 500,
      label: '零用金支出的分類（選填）', help: '一行一個，例：文具、餐費、交通。沒填就用系統預設（差旅、文具、雜費、餐費、交通、補充、其他）。',
      map: { to: 'manual', note: '零用金頁「管理分類」改（clinic_settings.petty_cash_categories）' } },
    { id: 'bonus_team', section: 'staff', type: 'textarea', maxLength: 2000,
      label: '有沒有團體獎金（全店達標大家一起分）', help: '例：全店月業績到 300 萬，提撥 1% 給全體員工平分。沒有就空白。',
      map: { to: 'manual', note: MANUAL_BONUS_RULES } },
    { id: 'bonus_other', section: 'staff', type: 'textarea', maxLength: 1000,
      label: '店長到職保障、年資加給（有的話）', help: '例：新店長前 3 個月薪資保障 6 萬；行政滿 2 年起每年加 1,000。沒有就空白。',
      map: { to: 'manual', note: MANUAL_BONUS_RULES } },
    { id: 'doctor_fee', section: 'staff', type: 'textarea', maxLength: 2000,
      label: '醫師費怎麼算', help: '例：注射類抽 20%、雷射類抽 15%、手術另計；有沒有保障底薪或每小時診費。',
      map: { to: 'manual', note: MANUAL_BONUS } },

    // ── 庫存 ──
    { id: 'inventory_retail', section: 'inventory', type: 'bool', default: false,
      label: '賣保養品等零售商品，要不要用系統扣庫存？', help: '要＝結帳時自動扣庫存、可以看存貨。不要＝系統不管零售庫存。',
      map: { to: 'setting', key: 'feature_flags', path: 'inventory_retail_enabled' } },
    { id: 'inventory_deduct', section: 'inventory', type: 'bool', default: false,
      label: '做療程用的耗材（針劑、藥品、耗材），要不要用系統扣庫存？', help: '要＝療程做完照設定的用量扣庫存，月底要盤點。不要＝系統不管耗材庫存。',
      map: { to: 'setting', key: 'feature_flags', path: 'inventory_deduct_enabled' } },
    { id: 'inventory_count_since', section: 'inventory', type: 'text', pattern: 'ym',
      showIf: { id: 'inventory_deduct', eq: true },
      label: '月底盤點從哪個月開始（選填）', help: '寫成 2026-12 這樣。沒填＝從正式上線那個月開始。',
      map: { to: 'setting', key: 'inventory_count_since', path: 'month' } },

    // ── 對外串接（不收金鑰、密碼）──
    { id: 'staff_url', section: 'integrations', type: 'text', pattern: 'https-origin',
      label: '員工系統要用什麼網址（選填）', help: '例：https://app.你的診所.com。要有自己的網域；還沒決定可以空白，我們會先給一個臨時網址。',
      map: { to: 'clinic_json', key: 'staffUrl' } },
    { id: 'booking_host', section: 'integrations', type: 'text', pattern: 'host',
      label: '線上預約要用什麼網址（選填）', help: '只寫網域，例：booking.你的診所.com。線上預約、門診時間表都在這個網址。',
      map: { to: 'clinic_json', key: 'bookingHost' } },
    { id: 'site_url', section: 'integrations', type: 'text', pattern: 'url', safe: true,
      label: '診所官網網址（選填）', help: '例：https://www.你的診所.com',
      map: { to: 'clinic_json', key: 'siteUrl', note: '同時寫進 clinic_profile.site_url' } },
    { id: 'line_oa_url', section: 'integrations', type: 'text', pattern: 'url',
      label: 'LINE 官方帳號加好友網址（選填）', help: '例：https://lin.ee/xxxxxxx。沒有官方帳號就空白。',
      map: { to: 'setting', key: 'clinic_profile', path: 'line_oa_url' } },
    { id: 'integrations_wanted', section: 'integrations', type: 'multi', default: [],
      options: [
        { value: 'line_login', label: '客人用 LINE 登入線上預約' },
        { value: 'line_oa_inbox', label: '客人傳給官方 LINE 的訊息收進系統' },
        { value: 'line_internal', label: '員工通知另開一個 LINE 帳號發到員工群組' },
        { value: 'meta_inbox', label: 'Facebook／Instagram 私訊收進系統' },
        { value: 'meta_capi', label: '成交資料回傳給 Meta 廣告（廣告成效）' },
        { value: 'website_form', label: '官網留資料表單的名單進系統' },
        { value: 'photo_backup', label: '療程照片備份到 Google 雲端硬碟' },
        { value: 'ai', label: 'AI 功能（預約助手、病歷摘要、證件辨識；要自己的 OpenAI 帳號付費）' },
        { value: 'appt_board', label: '預約表對外站（不用登入、共用一組密碼看當天預約）' },
      ],
      label: '要用哪些對外功能', help: '勾了的我們會列進導入清單，帶你到各家後台設定。金鑰之後在系統裡「系統管理 → 對外串接」貼，不要寫在這裡。',
      map: { to: 'manual', note: 'setup-clinic 的 checklist 步列出要到各家後台做的事；金鑰在系統裡貼' } },
    { id: 'integration_accounts', section: 'integrations', type: 'textarea', maxLength: 1000,
      label: '這些帳號是誰在管理？', help: '寫「誰」和「用哪個帳號（Email）登入」就好，不要寫密碼。例：網域 DNS、LINE Developers、Meta 企業管理平台、放照片的 Google 帳號、官網是誰架的。',
      map: { to: 'manual', note: 'DNS／Vercel／LINE／Meta／Google 後台要對方開權限給我們或一起操作' } },

    // ── 舊資料與上線安排 ──
    { id: 'golive_date', section: 'golive', type: 'date',
      label: '預計哪一天正式營運（選填）', help: '之前是測試期，可以隨便練習。上線那天由業主在系統裡按「切換正式營運」，單據號碼從那天重新開始。',
      map: { to: 'manual', note: '業主在系統裡「切換正式營運」（system_mode），不自動切' } },
    { id: 'admin_name', section: 'golive', type: 'text', required: true, safe: true, maxLength: 20,
      label: '第一個管理者帳號給誰（姓名）', help: '通常是業主本人。這個帳號登入後可以再建其他員工。',
      map: { to: 'setup', key: 'admin', path: 'name', note: 'node supabase/seed/create_admin.js --clinic <代號> --name <姓名>' } },
    { id: 'legacy_data', section: 'golive', type: 'multi', default: [],
      options: [
        { value: 'customers', label: '客人資料' },
        { value: 'staff', label: '員工名單' },
        { value: 'packages', label: '客人套票剩下的堂數' },
        { value: 'credit', label: '客人儲值金餘額' },
        { value: 'items', label: '療程、商品價目表' },
        { value: 'stock', label: '耗材品項和現在的庫存' },
        { value: 'suppliers', label: '供應商名單' },
      ],
      label: '有哪些舊資料要搬進來', help: '我們會給你 Excel 範本，照格式填好就能匯入。',
      map: { to: 'manual', note: '客人／員工／套票剩餘／儲值金餘額：shared/legacy-import.html；耗材與期初庫存、供應商：shared/inventory-import.html；療程商品與配方：bom-admin Excel' } },
    { id: 'legacy_package_accounting', section: 'golive', type: 'select', default: 'ask',
      showIf: { id: 'legacy_data', has: 'packages' },
      options: [
        { value: 'recognized', label: '舊系統賣的時候已經算收入' },
        { value: 'deferred', label: '舊帳掛預收，客人做了才算收入' },
        { value: 'ask', label: '不確定（請你們跟我的會計師確認）' },
      ],
      label: '客人套票剩下的堂數，舊系統的帳怎麼記',
      help: '已經算收入：搬進來不開傳票，之後做掉也不再算收入。掛預收：系統開一張期初傳票，之後做一堂算一堂收入。儲值金、預收款餘額一律開期初傳票。',
      map: { to: 'manual', note: '匯入套票剩餘時在 shared/legacy-import.html 選（import_package_balances p_accounting：recognized／deferred）' } },
    { id: 'legacy_source', section: 'golive', type: 'textarea', maxLength: 500,
      showIf: { id: 'legacy_data', nonEmpty: true },
      label: '舊資料現在放在哪裡', help: '例：○○診所系統（可以匯出 Excel）、自己做的 Excel、紙本。',
      map: { to: 'manual', note: '看格式決定要不要先幫忙轉成範本' } },
    { id: 'golive_keep_customers', section: 'golive', type: 'select', default: 'all',
      label: '測試期建的客人，上線時怎麼處理', help: '測試期的交易（結帳、執行單）上線時一律清掉；客人資料可以留。',
      options: [{ value: 'all', label: '全部留下' }, { value: 'pick', label: '上線那天再自己勾要留哪些' }, { value: 'none', label: '全部清掉' }],
      map: { to: 'manual', note: '切換正式營運時的保留選項（golive_switch customers），業主切換時選' } },
  ];

  // ── 驗證 ──
  const PATTERNS = {
    phone: { re: /^[0-9()+# -]{6,30}$/, msg: '電話只能有數字、空格、-、( )、#' },
    email: { re: /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/, msg: 'Email 格式不對' },
    url: { re: /^https?:\/\/[^\s<>"'\\`]+$/i, msg: '網址要用 http:// 或 https:// 開頭' },
    'https-origin': { re: /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i, msg: '要長得像 https://app.你的診所.com（不要帶路徑，最後不要斜線）' },
    host: { re: /^[a-z0-9.-]+\.[a-z]{2,}$/i, msg: '只寫網域，例 booking.你的診所.com（不含 https://）' },
    taxid: { re: /^[0-9]{8}$/, msg: '統一編號是 8 碼數字' },
    prefix: { re: /^[A-Z]{1,4}$/, msg: '1～4 個大寫英文字母' },
    latlng: { re: /^\s*-?\d{1,2}(\.\d+)?\s*[,，]\s*-?\d{1,3}(\.\d+)?\s*$/, msg: '格式是「緯度, 經度」，例 25.04776, 121.51706' },
    ym: { re: /^20\d\d-(0[1-9]|1[0-2])$/, msg: '寫成 2026-12 這樣' },
    latin: { re: /^[A-Za-z0-9 .,&()'-]*$/, msg: '只能用英文字母、數字、空格' },
  };
  // 會被塞進網頁、程式字串的欄位：不准有會跳脫的字元（跟 scripts/build.js、save_legal_entity 一樣）
  const UNSAFE = /['"<>&\\`$\r\n]/;
  const HEX = /^#[0-9A-Fa-f]{6}$/;
  const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

  const byId = {};
  QUESTIONS.forEach((q) => { byId[q.id] = q; });

  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function isEmpty(v) {
    return v == null || v === '' || (Array.isArray(v) && v.length === 0);
  }
  function defaults() {
    const a = {};
    QUESTIONS.forEach((q) => { if (q.default !== undefined) a[q.id] = clone(q.default); });
    return a;
  }
  function visible(q, answers) {
    const s = q.showIf;
    if (!s) return true;
    const src = byId[s.id];
    if (src && !visible(src, answers)) return false;
    const v = answers ? answers[s.id] : undefined;
    if ('eq' in s) return v === s.eq;
    if ('in' in s) return s.in.indexOf(v) >= 0;
    if ('has' in s) return Array.isArray(v) && v.indexOf(s.has) >= 0;
    if ('gt' in s) return Number(v) > s.gt;
    if ('nonEmpty' in s) return !isEmpty(v);
    return true;
  }
  function splitRow(line) { return String(line).split(/[｜|]/).map((x) => x.trim()); }

  // 檢查一題；回錯誤訊息（字串）或 null。v 是正規化前的原始答案
  function checkOne(q, v) {
    if (isEmpty(v)) return q.required ? '這題要填' : null;
    switch (q.type) {
      case 'text': case 'textarea': {
        if (typeof v !== 'string') return '格式不對';
        const s = v.trim();
        if (!s) return q.required ? '這題要填' : null;
        if (q.maxLength && s.length > q.maxLength) return '太長了（最多 ' + q.maxLength + ' 字）';
        if (q.safe && UNSAFE.test(s)) return '不能有 \' " < > & \\ ` $ 這些符號';
        if (q.pattern && PATTERNS[q.pattern] && !PATTERNS[q.pattern].re.test(s)) return PATTERNS[q.pattern].msg;
        if (q.pattern === 'latlng') {
          const ll = s.split(/[,，]/).map(Number);
          if (Math.abs(ll[0]) > 90 || Math.abs(ll[1]) > 180) return '緯度要在 -90～90、經度要在 -180～180';
        }
        return null;
      }
      case 'number': {
        const n = Number(v);
        if (v === '' || !isFinite(n)) return '要填數字';
        if (q.min != null && n < q.min) return '最小 ' + q.min;
        if (q.max != null && n > q.max) return '最大 ' + q.max;
        return null;
      }
      case 'select':
        return (q.options || []).some((o) => o.value === v) ? null : '請從選項裡選';
      case 'multi':
        if (!Array.isArray(v)) return '格式不對';
        for (const x of v) if (!(q.options || []).some((o) => o.value === x)) return '有不認得的選項：' + x;
        return null;
      case 'bool':
        return typeof v === 'boolean' ? null : '請選是或否';
      case 'color':
        return HEX.test(String(v)) ? null : '顏色要是 #RRGGBB';
      case 'roles': {
        if (typeof v !== 'object' || Array.isArray(v)) return '格式不對';
        const miss = ROLES.filter((r) => !v[r.code] || !ROLE_HAS.some((o) => o.value === v[r.code].has));
        if (miss.length === ROLES.length) return q.required ? '這題要填' : null;
        if (miss.length) return '還沒選：' + miss.map((r) => r.name).join('、');
        if (v.OWN.has !== 'yes') return '一定要有業主（院長、負責人）';
        for (const r of ROLES) {
          const x = v[r.code];
          if (x.title != null && String(x.title).length > 20) return r.name + '的職稱太長（最多 20 字）';
          if (x.title && UNSAFE.test(String(x.title))) return r.name + '的職稱不能有 \' " < > & \\ ` $ 這些符號';
          if (x.has === 'yes' && x.count != null && x.count !== '' && !(Number.isInteger(Number(x.count)) && Number(x.count) >= 1 && Number(x.count) <= 200)) return r.name + '的人數要是 1～200';
          if (x.has === 'merge') {
            const t = v[x.with];
            if (!x.with || !t) return r.name + '：請選由哪個職位兼';
            if (x.with === r.code || t.has !== 'yes') return r.name + '：兼任的職位要是「有這個職位」的';
          }
        }
        return null;
      }
      case 'flow': {
        if (typeof v !== 'object' || Array.isArray(v) || !FLOW_CHOICES.some((o) => o.value === v.v)) return q.required ? '請選一個' : null;
        const n = String(v.note || '').trim();
        if (v.v === 'diff' && n.length < 4) return '請寫你們怎麼做（至少幾個字，例：諮詢師直接收款）';
        if (n.length > 600) return '說明太長（最多 600 字）';
        return null;
      }
      case 'date':
        return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) && !isNaN(Date.parse(v)) ? null : '日期格式不對';
      case 'list': {
        if (!Array.isArray(v)) return '格式不對';
        const rows = v.map((x) => String(x).trim()).filter(Boolean);
        if (!rows.length) return q.required ? '至少填一行' : null;
        if (rows.length > 50) return '最多 50 行';
        for (let i = 0; i < rows.length; i++) {
          if (UNSAFE.test(rows[i])) return '第 ' + (i + 1) + ' 行不能有 \' " < > & \\ ` $ 這些符號';
          if (q.listFields) {
            const c = splitRow(rows[i]);
            if (!c[0]) return '第 ' + (i + 1) + ' 行要先寫「' + q.listFields[0] + '」';
            if (c.length > q.listFields.length) return '第 ' + (i + 1) + ' 行分隔太多（格式：' + q.listFields.join('｜') + '）';
            for (const k of (q.listNumeric || [])) {
              if (c[k] != null && c[k] !== '' && !(isFinite(Number(c[k])) && Number(c[k]) >= 0 && Number(c[k]) <= 20)) {
                return '第 ' + (i + 1) + ' 行的「' + q.listFields[k] + '」要是 0～20 的數字';
              }
            }
          } else if (rows[i].length > (q.itemMax || 30)) return '第 ' + (i + 1) + ' 行太長（最多 ' + (q.itemMax || 30) + ' 字）';
          else if (rows.indexOf(rows[i]) < i) return '第 ' + (i + 1) + ' 行跟前面重複了';
        }
        return null;
      }
      case 'time-table': {
        if (typeof v !== 'object' || Array.isArray(v)) return '格式不對';
        let open = 0;
        for (let w = 0; w < 7; w++) {
          const d = v[w] !== undefined ? v[w] : v[String(w)];
          if (d == null) continue;
          if (!TIME.test(d.start || '') || !TIME.test(d.end || '')) return WEEKDAYS[w] + '的時間格式不對（例 10:00）';
          if (d.start >= d.end) return WEEKDAYS[w] + '的開門時間要早於關門時間';
          open++;
        }
        return open ? null : '至少要有一天營業';
      }
      default:
        return '不認得的題型';
    }
  }

  // 整份答案：回 { errors: [{ id, section, msg }], values: { id: 正規化後的值 } }（不顯示的題目不檢查、不輸出）
  function validate(answers) {
    const a = answers || {};
    const errors = [], values = {};
    for (const q of QUESTIONS) {
      if (!visible(q, a)) continue;
      const v = a[q.id];
      const msg = checkOne(q, v);
      if (msg) { errors.push({ id: q.id, section: q.section, msg }); continue; }
      if (isEmpty(v)) continue;
      values[q.id] = normalize(q, v);
    }
    return { errors, values };
  }
  function normalize(q, v) {
    switch (q.type) {
      case 'text': case 'textarea': return String(v).trim();
      case 'number': return Number(v);
      case 'color': return String(v).toUpperCase();
      case 'list': return v.map((x) => String(x).trim()).filter(Boolean);
      case 'time-table': {
        const o = {};
        for (let w = 0; w < 7; w++) {
          const d = v[w] !== undefined ? v[w] : v[String(w)];
          o[String(w)] = d == null ? null : { start: d.start, end: d.end };
        }
        return o;
      }
      default: return clone(v);
    }
  }

  // ── 主題色：選一個主色 → 自動配出其他深淺（scripts/new-clinic.js 和問卷頁的預覽共用）──
  function hexToRgb(h) { const x = String(h).replace('#', ''); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)); }
  function rgbToHex(c) { return '#' + c.map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('').toUpperCase(); }
  function mix(h, to, t) { const a = hexToRgb(h), b = to === 'white' ? [255, 255, 255] : [0, 0, 0]; return rgbToHex(a.map((x, i) => x + (b[i] - x) * t)); }
  function luminance(h) {
    const c = hexToRgb(h).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrastWithWhite(h) { return 1.05 / (luminance(h) + 0.05); }
  function deriveTheme(primary) {
    const p = String(primary).toUpperCase();
    if (!HEX.test(p)) throw new Error('主色要是 #RRGGBB');
    return {
      primary: p,
      primaryHover: mix(p, 'black', 0.25),
      primaryDeep: mix(p, 'black', 0.24),
      primarySoft: mix(p, 'white', 0.93),
      primaryBorder: mix(p, 'white', 0.77),
      accent: mix(p, 'black', 0.15),
      primaryDark: mix(p, 'white', 0.35),
      primaryDarkHover: mix(p, 'white', 0.5),
    };
  }

  const api = { VERSION, FORM, SECTIONS, QUESTIONS, TYPES, MAP_TO, WEEKDAYS, ROLES, ROLE_HAS, FLOW_CHOICES, ONBOARDING_FIELDS, ONBOARDING_ORDER, PATTERNS,
    byId, defaults, visible, validate, checkOne, splitRow, deriveTheme, contrastWithWhite };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ZyOnboardingQuestions = api;
})(typeof window !== 'undefined' ? window : this);
