import {local} from './util.js';
const en={
 home:'Fri home',skip:'Skip to content',messages:'Messages',deadlines:'Deadlines',windows:'Windows',download:'Download',pricing:'Pricing',openCalendar:'Open calendar',menu:'Menu',language:'Tiếng Việt',pause:'Pause water',play:'Move water',
 titleHome:'Fri. A calendar that reads your messy plans',titlePricing:'Pricing · Fri.',titleApp:'Your calendar · Fri.',
 h1:'A calendar that reads your messy plans',typePlan:'Type a plan',example:'Coffee with Linh on Friday at 3 pm',drop:'Drop it in',keep:'Keep it in my calendar',another:'Drop another',
 needPlan:'Add what it is and when, such as “dentist Monday 9 am”.',pickDay:'Which day?',pickTime:'What time?',landed:'{title} landed on {when}.',
 lecture:'Design lecture',lab:'Physics lab',team:'Team project',gym:'Gym',draft:'Write draft',report:'Submit report',brunch:'Brunch',
 storm:'Everything wants your attention',makeRoom:'Make room',again:'Throw them back in',
 sorted:'Eight messages became plans. Two were only noise.',
 due:'Due Friday. When will you do it?',hoursWork:'Hours of work',startBefore:'Start',daysBefore:'{n} days before',dayBefore:'1 day before',fits:'{h} hours fit around your classes.',tight:'Only {a} of {h} hours fit. Start earlier.',essay:'Essay',classs:'Class',seminar:'Seminar',statistics:'Statistics',workN:'Essay, part {n}',hoursShort:'{n} h',
 spot:'On Windows, Fri spots plans as you type',chatWith:'Linh',chatThem:'We still need to pick a time for the library',chatText:'See you at the library Thursday 2 pm',addToFri:'Add to Fri',added:'Added',chatLabel:'Your message',noPlan:'No plan in this message yet.',
 getFri:'Get Fri',winName:'Windows',winMeta:'Version 0.13.2 preview, unsigned installer',macName:'macOS',macMeta:'Version 0.13.1 preview, not notarized',andName:'Android',andMeta:'Early alpha for ARM64 phones',webName:'Browser',webMeta:'Saved on this device, no account',
 brandLine:'Your chaos has a time slot.',source:'Source on GitHub',
 priceH:'Free now. More room later.',free:'Free',premium:'Premium',perMonth:'a month',soon:'Coming soon',freeList:['Appointments and deadlines','Import from files, text and pictures','Desktop widgets and reminders','Backups you control'],premList:['Everything in Free','Your own background pictures','Fine control of glass and motion','Find a time with friends'],openFree:'Open calendar',openai:'Reading pictures works on your device. Connecting your own OpenAI key is optional and OpenAI bills you for it.',
 today:'Today',prev:'Previous',next:'Next',week:'Week',day:'Day',month:'Month',list:'List',search:'Search plans',importT:'Import',more:'More',add:'Add',addPlaceholder:'Add a plan, such as “gym tomorrow 7 am”',
 sampleBar:'Sample week',startMine:'Start with an empty calendar',sampleGone:'The sample week is gone. Your own plan is saved.',
 newPlan:'New plan',editPlan:'Edit plan',title:'Title',kind:'Kind',appointment:'Appointment',deadline:'Deadline',dayF:'Day',start:'Starts',dueAt:'Due at',length:'Length',minutes:'min',place:'Place',notes:'Notes',colour:'Colour',cat_Personal:'Personal',cat_Work:'Work',cat_Class:'Class',save:'Save',del:'Delete',done:'Done',notDone:'Not done',close:'Close',undo:'Undo',
 findTime:'Find time to do it',hoursNeeded:'Hours of work',daysAhead:'Days before',plan:'Plan it',planned:'{n} work blocks added.',notEnough:'There is not enough free time before the deadline. Use fewer hours or start earlier.',
 saved:'Saved',deleted:'Deleted {title}',moved:'Moved to {when}',overlap:'This overlaps {title}.',saveAnyway:'Save anyway',errTitle:'Give the plan a title.',errEnd:'The plan has to end before midnight.',errDate:'Choose a day and a time.',saveFail:'The change could not be saved. {why}',memory:'This browser blocks saving. Plans disappear when you close the page.',
 noResults:'No plans match “{q}”.',emptyList:'Nothing coming up.',allDay:'All day',moreN:'{n} more',
 importH:'Bring in your plans',importText:'Paste messages, a timetable or an email',read:'Read it',file:'Choose a file',fileKinds:'ICS, CSV, JSON, text or a picture',fileKindsLocal:'ICS, CSV, JSON or text',found:'{n} plans found',foundOne:'1 plan found',nothingFound:'No dates found. Include a day and a time.',addN:'Add {n} plans',addOne:'Add 1 plan',missing:'Fill in what is missing',alreadyIn:'Already in your calendar',past:'Already past',importDone:'{n} plans added.',reading:'Reading the picture…',tooBig:'Choose a file under 8 MB.',readFail:'This file could not be read. {why}',changes:'{n} changes to existing plans were left out. Open them by hand.',back:'Back',cancel:'Cancel',checkOcr:'Check each line against your picture.',
 backup:'Save a backup',restore:'Restore a backup',restoreH:'Replace your calendar?',restoreP:'The backup has {n} plans. Your current {m} plans will be replaced.',restoreGo:'Replace',exportIcs:'Export for other calendars',classic:'Classic layout',exported:'{n} plans exported.',restored:'Backup restored.',
 discardQ:'Discard your changes?',discard:'Discard',keepEditing:'Keep editing',every:'Every {days}',fromD:'First day',untilD:'Last day',
 loading:'Filling the pool',now:'Now',newAt:'New plan, {when}',conflictStale:'Your calendar changed in another tab. The latest version is shown.'};
const vi={
 home:'Trang chủ Fri',skip:'Đến nội dung',messages:'Tin nhắn',deadlines:'Deadline',windows:'Windows',download:'Tải về',pricing:'Bảng giá',openCalendar:'Mở lịch',menu:'Menu',language:'English',pause:'Dừng nước',play:'Cho nước chảy',
 titleHome:'Fri. Cuốn lịch hiểu những kế hoạch lộn xộn',titlePricing:'Bảng giá · Fri.',titleApp:'Lịch của bạn · Fri.',
 h1:'Cuốn lịch hiểu những kế hoạch lộn xộn',typePlan:'Gõ một kế hoạch',example:'Cà phê với Linh thứ sáu 15:00',drop:'Thả xuống',keep:'Giữ trong lịch của tôi',another:'Thả thêm',
 needPlan:'Ghi việc gì và khi nào, ví dụ “khám răng thứ hai 9:00”.',pickDay:'Ngày nào?',pickTime:'Mấy giờ?',landed:'{title} đã vào {when}.',
 lecture:'Học thiết kế',lab:'Thí nghiệm lý',team:'Bài nhóm',gym:'Tập gym',draft:'Viết nháp',report:'Nộp báo cáo',brunch:'Ăn sáng muộn',
 storm:'Cái gì cũng đòi bạn chú ý',makeRoom:'Dọn chỗ',again:'Ném lại xuống nước',sorted:'Tám tin nhắn thành kế hoạch. Hai tin chỉ là nhiễu.',
 due:'Thứ sáu nộp. Bao giờ làm?',hoursWork:'Số giờ làm',startBefore:'Bắt đầu',daysBefore:'trước {n} ngày',dayBefore:'trước 1 ngày',fits:'{h} giờ vừa khít quanh lịch học.',tight:'Chỉ đủ chỗ cho {a} trên {h} giờ. Hãy bắt đầu sớm hơn.',essay:'Bài luận',classs:'Lớp học',seminar:'Hội thảo',statistics:'Thống kê',workN:'Bài luận, phần {n}',hoursShort:'{n} giờ',
 spot:'Trên Windows, Fri nhận ra lịch hẹn khi bạn gõ',chatWith:'Linh',chatThem:'Mình vẫn chưa chốt giờ đi thư viện',chatText:'Hẹn ở thư viện thứ năm 14:00',addToFri:'Thêm vào Fri',added:'Đã thêm',chatLabel:'Tin nhắn của bạn',noPlan:'Tin nhắn này chưa có lịch hẹn.',
 getFri:'Tải Fri',winName:'Windows',winMeta:'Bản xem trước 0.13.2, bộ cài chưa ký số',macName:'macOS',macMeta:'Bản xem trước 0.13.1, chưa công chứng',andName:'Android',andMeta:'Bản alpha sớm cho máy ARM64',webName:'Trình duyệt',webMeta:'Lưu trên thiết bị này, không cần tài khoản',
 brandLine:'Hỗn loạn của bạn có một khung giờ.',source:'Mã nguồn trên GitHub',
 priceH:'Giờ miễn phí. Sau này rộng hơn.',free:'Miễn phí',premium:'Premium',perMonth:'mỗi tháng',soon:'Sắp có',freeList:['Lịch hẹn và deadline','Nhập từ tệp, văn bản và ảnh','Tiện ích màn hình và nhắc việc','Bản sao lưu do bạn giữ'],premList:['Mọi thứ trong bản miễn phí','Ảnh nền của riêng bạn','Tinh chỉnh kính và chuyển động','Tìm giờ rảnh chung với bạn bè'],openFree:'Mở lịch',openai:'Đọc ảnh chạy ngay trên máy bạn. Kết nối khóa OpenAI riêng là tùy chọn và OpenAI tính phí với bạn.',
 today:'Hôm nay',prev:'Trước',next:'Sau',week:'Tuần',day:'Ngày',month:'Tháng',list:'Danh sách',search:'Tìm kế hoạch',importT:'Nhập lịch',more:'Tùy chọn',add:'Thêm',addPlaceholder:'Thêm kế hoạch, ví dụ “tập gym mai 7:00”',
 sampleBar:'Tuần mẫu',startMine:'Bắt đầu với lịch trống',sampleGone:'Đã bỏ tuần mẫu. Kế hoạch của bạn đã được lưu.',
 newPlan:'Kế hoạch mới',editPlan:'Sửa kế hoạch',title:'Tên',kind:'Loại',appointment:'Lịch hẹn',deadline:'Deadline',dayF:'Ngày',start:'Bắt đầu',dueAt:'Hạn lúc',length:'Thời lượng',minutes:'phút',place:'Địa điểm',notes:'Ghi chú',colour:'Màu',cat_Personal:'Cá nhân',cat_Work:'Công việc',cat_Class:'Lớp học',save:'Lưu',del:'Xóa',done:'Xong',notDone:'Chưa xong',close:'Đóng',undo:'Hoàn tác',
 findTime:'Tìm giờ để làm',hoursNeeded:'Số giờ làm',daysAhead:'Trước mấy ngày',plan:'Xếp giờ',planned:'Đã thêm {n} khung giờ làm.',notEnough:'Không đủ giờ trống trước hạn. Giảm số giờ hoặc bắt đầu sớm hơn.',
 saved:'Đã lưu',deleted:'Đã xóa {title}',moved:'Đã chuyển sang {when}',overlap:'Trùng giờ với {title}.',saveAnyway:'Vẫn lưu',errTitle:'Đặt tên cho kế hoạch.',errEnd:'Kế hoạch phải kết thúc trước nửa đêm.',errDate:'Chọn ngày và giờ.',saveFail:'Chưa lưu được thay đổi. {why}',memory:'Trình duyệt này chặn việc lưu. Kế hoạch sẽ mất khi bạn đóng trang.',
 noResults:'Không có kế hoạch nào khớp “{q}”.',emptyList:'Chưa có gì sắp tới.',allDay:'Cả ngày',moreN:'còn {n}',
 importH:'Đưa kế hoạch của bạn vào',importText:'Dán tin nhắn, thời khóa biểu hoặc email',read:'Đọc',file:'Chọn tệp',fileKinds:'ICS, CSV, JSON, văn bản hoặc ảnh',fileKindsLocal:'ICS, CSV, JSON hoặc văn bản',found:'Tìm thấy {n} kế hoạch',foundOne:'Tìm thấy 1 kế hoạch',nothingFound:'Không thấy ngày nào. Hãy ghi rõ ngày và giờ.',addN:'Thêm {n} kế hoạch',addOne:'Thêm 1 kế hoạch',missing:'Điền phần còn thiếu',alreadyIn:'Đã có trong lịch',past:'Đã qua',importDone:'Đã thêm {n} kế hoạch.',reading:'Đang đọc ảnh…',tooBig:'Chọn tệp dưới 8 MB.',readFail:'Không đọc được tệp này. {why}',changes:'{n} thay đổi với lịch đã có chưa được áp dụng. Hãy tự sửa.',back:'Quay lại',cancel:'Hủy',checkOcr:'Đối chiếu từng dòng với ảnh.',
 backup:'Lưu bản sao',restore:'Khôi phục bản sao',restoreH:'Thay lịch hiện tại?',restoreP:'Bản sao có {n} kế hoạch. {m} kế hoạch hiện tại sẽ bị thay.',restoreGo:'Thay',exportIcs:'Xuất cho ứng dụng lịch khác',classic:'Giao diện cũ',exported:'Đã xuất {n} kế hoạch.',restored:'Đã khôi phục bản sao.',
 discardQ:'Bỏ các thay đổi?',discard:'Bỏ',keepEditing:'Sửa tiếp',every:'Mỗi {days}',fromD:'Ngày đầu',untilD:'Ngày cuối',
 loading:'Đang đổ nước',now:'Bây giờ',newAt:'Kế hoạch mới, {when}',conflictStale:'Lịch đã thay đổi ở thẻ khác. Đang hiện bản mới nhất.'};
const all={en,vi};
export const state={lang:local.get('fri-lang')==='vi'?'vi':'en'};
export function setLang(l){state.lang=l;local.set('fri-lang',l);document.documentElement.lang=l}
export function t(k,v){let s=all[state.lang][k]??en[k]??k;if(v&&typeof s==='string')for(const [a,b]of Object.entries(v))s=s.replaceAll('{'+a+'}',b);return s}
const loc=()=>state.lang==='vi'?'vi-VN':'en-GB';
const fmt=(d,o)=>new Intl.DateTimeFormat(loc(),o).format(d);
export const dayShort=d=>state.lang==='vi'?['CN','T2','T3','T4','T5','T6','T7'][d.getDay()]:fmt(d,{weekday:'short'});
export const dayLong=d=>fmt(d,{weekday:'long',day:'numeric',month:'long'});
export const monthName=d=>{const s=fmt(d,{month:'long',year:'numeric'});return s[0].toUpperCase()+s.slice(1)};
export const range=(a,b)=>a.getMonth()===b.getMonth()?`${a.getDate()}–${fmt(b,{day:'numeric',month:'long',year:'numeric'})}`:`${fmt(a,{day:'numeric',month:'short'})} – ${fmt(b,{day:'numeric',month:'short',year:'numeric'})}`;
export const clock=v=>{const [h,m]=v.split(':').map(Number);if(state.lang==='vi')return v;return (h%12||12)+(m?':'+String(m).padStart(2,'0'):'')+(h<12?' am':' pm')};
export const when=(d,tm)=>dayLong(new Date(d+'T12:00:00'))+', '+clock(tm);
