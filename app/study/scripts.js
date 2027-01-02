// The alphabets, each in the order it is taught: a letter and how it sounds, and
// its name where it has one. Letters a language adds or leaves out are named
// with that language.
const { kana, sounds } = require("./kana");
const pairs = (text) =>
  text
    .trim()
    .split(/\s+/)
    .map((one) => one.split("="))
    .map(([sign, sound, name = ""]) => [sign, sound.replace(/_/g, " "), name.replace(/_/g, " ")]);

const hiragana = pairs(`あ=a い=i う=u え=e お=o か=ka き=ki く=ku け=ke こ=ko さ=sa し=shi す=su せ=se そ=so た=ta ち=chi つ=tsu て=te と=to な=na に=ni ぬ=nu ね=ne の=no は=ha ひ=hi ふ=fu へ=he ほ=ho ま=ma み=mi む=mu め=me も=mo や=ya ゆ=yu よ=yo ら=ra り=ri る=ru れ=re ろ=ro わ=wa を=o ん=n
が=ga ぎ=gi ぐ=gu げ=ge ご=go ざ=za じ=ji ず=zu ぜ=ze ぞ=zo だ=da ぢ=ji づ=zu で=de ど=do ば=ba び=bi ぶ=bu べ=be ぼ=bo ぱ=pa ぴ=pi ぷ=pu ぺ=pe ぽ=po`);
const katakana = hiragana.map(([sign, sound]) => [String.fromCodePoint(sign.codePointAt(0) + 96), sound, ""]);
const hangul = pairs(`ㅏ=a ㅓ=eo,_like_o_in_“son” ㅗ=o ㅜ=u ㅡ=eu,_like_u_with_flat_lips ㅣ=i,_like_ee ㄱ=g_or_k ㄴ=n ㄷ=d_or_t ㄹ=r_or_l ㅁ=m ㅂ=b_or_p ㅅ=s ㅇ=silent,_ng_at_the_end ㅈ=j ㅎ=h ㅐ=ae ㅔ=e ㅑ=ya ㅕ=yeo ㅛ=yo ㅠ=yu ㅊ=ch ㅋ=k ㅌ=t ㅍ=p ㄲ=kk,_tense ㄸ=tt,_tense ㅃ=pp,_tense ㅆ=ss,_tense ㅉ=jj,_tense ㅒ=yae ㅖ=ye ㅘ=wa ㅙ=wae ㅚ=oe,_like_we ㅝ=wo ㅞ=we ㅟ=wi ㅢ=ui`);
const cyrillic = {
  ru: `а=a о=o э=e у=u ы=y,_far_back_in_the_mouth и=ee м=m т=t к=k с=s в=v н=n р=r,_rolled х=kh б=b г=g д=d з=z л=l п=p ф=f е=ye ё=yo ю=yu я=ya й=y ж=zh ц=ts ч=ch ш=sh щ=shch,_softer ъ=hard_sign,_a_small_break ь=soft_sign,_softens`,
  uk: `а=a о=o е=e у=u и=y,_as_in_“bit” і=ee м=m т=t к=k с=s в=v н=n р=r,_rolled х=kh б=b г=h ґ=g д=d з=z л=l п=p ф=f є=ye ї=yi ю=yu я=ya й=y ж=zh ц=ts ч=ch ш=sh щ=shch ь=soft_sign,_softens`,
  be: `а=a о=o э=e у=u ы=y,_far_back і=ee м=m т=t к=k с=s в=v ў=w н=n р=r,_rolled х=kh б=b г=h д=d з=z л=l п=p ф=f е=ye ё=yo ю=yu я=ya й=y ж=zh ц=ts ч=ch ш=sh ь=soft_sign,_softens`,
  bg: `а=a о=o е=e у=u и=ee ъ=u,_as_in_“turn” м=m т=t к=k с=s в=v н=n р=r х=h б=b г=g д=d з=z л=l п=p ф=f ж=zh ц=ts ч=ch ш=sh щ=sht ю=yu я=ya й=y ь=softens,_before_о`,
  mk: `а=a о=o е=e у=u и=ee м=m т=t к=k с=s в=v н=n р=r х=h б=b г=g д=d з=z л=l п=p ф=f ј=y ж=zh ц=ts ч=ch џ=j ш=sh ѕ=dz ѓ=soft_g ќ=soft_k љ=ly њ=ny`,
  mn: `а=a э=e и=i о=o у=u ө=ö,_between_o_and_u ү=ü м=m т=t к=k с=s в=w н=n р=r х=kh б=b г=g д=d з=dz л=l п=p ф=f е=ye ё=yo ю=yu я=ya й=y ж=j ц=ts ч=ch ш=sh ы=ee,_long ь=soft_sign ъ=hard_sign`,
  kk: `а=a ә=ä о=o ө=ö ұ=u ү=ü у=u_or_w ы=short_y і=short_i е=ye и=ee э=e м=m т=t к=k қ=deep_k с=s в=v н=n ң=ng р=r х=kh һ=h б=b г=g ғ=gh д=d з=z л=l п=p ф=f ж=zh ш=sh й=y ю=yu я=ya ц=ts ч=ch`,
  ky: `а=a о=o ө=ö у=u ү=ü ы=short_y и=i э=e е=ye м=m т=t к=k с=s в=v н=n ң=ng р=r х=kh б=b г=g д=d з=z л=l п=p ф=f ж=j ч=ch ш=sh й=y ё=yo ю=yu я=ya ц=ts`,
  tg: `а=a о=o,_long у=u ӯ=ü,_long и=i ӣ=ee,_at_the_end э=e е=ye м=m т=t к=k қ=deep_k с=s в=v н=n р=r х=kh ҳ=h б=b г=g ғ=gh д=d з=z л=l п=p ф=f ж=zh ч=ch ҷ=j ш=sh й=y ё=yo ю=yu я=ya ъ=a_small_break`,
};
const alphabets = {
  greek: `α=a=alfa β=v=vita γ=gh,_y_before_e_and_i=gamma δ=th,_as_in_“this”=delta ε=e=epsilon ζ=z=zita η=ee=ita θ=th,_as_in_“think”=thita ι=ee=yota κ=k=kappa λ=l=lamda μ=m=mi ν=n=ni ξ=ks=ksi ο=o=omikron π=p=pi ρ=r=ro σ=s=sigma ς=s,_at_the_end=final_sigma τ=t=taf υ=ee=ipsilon φ=f=fi χ=h,_as_in_“loch”=hi ψ=ps=psi ω=o=omega`,
  hebrew: `א=silent=alef ב=b_or_v=bet ג=g=gimel ד=d=dalet ה=h=he ו=v,_o_or_u=vav ז=z=zayin ח=kh,_in_the_throat=chet ט=t=tet י=y_or_ee=yod כ=k_or_kh=kaf ך=kh,_at_the_end=final_kaf ל=l=lamed מ=m=mem ם=m,_at_the_end=final_mem נ=n=nun ן=n,_at_the_end=final_nun ס=s=samekh ע=silent=ayin פ=p_or_f=pe ף=f,_at_the_end=final_pe צ=ts=tsadi ץ=ts,_at_the_end=final_tsadi ק=k=kuf ר=r=resh ש=sh_or_s=shin ת=t=tav`,
  arabic: `ا=a,_long=alif ب=b=ba ت=t=ta ث=th,_as_in_“think”=tha ج=j=jim ح=h,_from_the_throat=ḥa خ=kh=kha د=d=dal ذ=th,_as_in_“this”=dhal ر=r,_rolled=ra ز=z=zay س=s=sin ش=sh=shin ص=s,_heavy=ṣad ض=d,_heavy=ḍad ط=t,_heavy=ṭa ظ=th,_heavy=ẓa ع=from_deep_in_the_throat=ʿayn غ=gh,_like_a_French_r=ghayn ف=f=fa ق=q,_far_back=qaf ك=k=kaf ل=l=lam م=m=mim ن=n=nun ه=h=ha و=w_or_u=waw ي=y_or_ee=ya ة=a,_at_the_end=ta_marbuta ء=a_small_break=hamza`,
  devanagari: `अ=a आ=aa इ=i ई=ee उ=u ऊ=oo ए=e ऐ=ai ओ=o औ=au ऋ=ri क=ka ख=kha ग=ga घ=gha च=cha छ=chha ज=ja झ=jha ट=ta,_tongue_curled ठ=tha,_tongue_curled ड=da,_tongue_curled ढ=dha,_tongue_curled ण=na,_tongue_curled त=ta,_at_the_teeth थ=tha,_at_the_teeth द=da,_at_the_teeth ध=dha,_at_the_teeth न=na प=pa फ=pha ब=ba भ=bha म=ma य=ya र=ra ल=la व=va श=sha ष=sha,_tongue_curled स=sa ह=ha`,
  bengali: `অ=o আ=a ই=i ঈ=ee উ=u ঊ=oo ঋ=ri এ=e ঐ=oi ও=o,_round ঔ=ou ক=ko খ=kho গ=go ঘ=gho ঙ=ngo চ=cho ছ=chho জ=jo ঝ=jho ট=to,_tongue_curled ঠ=tho,_tongue_curled ড=do,_tongue_curled ঢ=dho,_tongue_curled ত=to,_at_the_teeth থ=tho,_at_the_teeth দ=do,_at_the_teeth ধ=dho,_at_the_teeth ন=no প=po ফ=pho ব=bo ভ=bho ম=mo য=jo র=ro ল=lo শ=sho স=so হ=ho`,
  tamil: `அ=a ஆ=aa இ=i ஈ=ee உ=u ஊ=oo எ=e ஏ=e,_long ஐ=ai ஒ=o ஓ=o,_long ஔ=au க=ka ங=nga ச=sa_or_cha ஞ=nya ட=ta,_tongue_curled ண=na,_tongue_curled த=tha ந=na,_at_the_teeth ப=pa ம=ma ய=ya ர=ra ல=la வ=va ழ=zha,_tongue_far_back ள=la,_tongue_curled ற=ra,_strong ன=na ஜ=ja ஷ=sha ஸ=sa ஹ=ha`,
  telugu: `అ=a ఆ=aa ఇ=i ఈ=ee ఉ=u ఊ=oo ఎ=e ఏ=e,_long ఐ=ai ఒ=o ఓ=o,_long ఔ=au క=ka ఖ=kha గ=ga ఘ=gha చ=cha ఛ=chha జ=ja ఝ=jha ట=ta,_tongue_curled ఠ=tha,_tongue_curled డ=da,_tongue_curled ఢ=dha,_tongue_curled ణ=na,_tongue_curled త=ta థ=tha ద=da ధ=dha న=na ప=pa ఫ=pha బ=ba భ=bha మ=ma య=ya ర=ra ల=la వ=va శ=sha ష=sha,_tongue_curled స=sa హ=ha ళ=la,_tongue_curled`,
  malayalam: `അ=a ആ=aa ഇ=i ഈ=ee ഉ=u ഊ=oo എ=e ഏ=e,_long ഐ=ai ഒ=o ഓ=o,_long ഔ=au ക=ka ഖ=kha ഗ=ga ഘ=gha ങ=nga ച=cha ഛ=chha ജ=ja ഞ=nya ട=ta,_tongue_curled ഠ=tha,_tongue_curled ഡ=da,_tongue_curled ണ=na,_tongue_curled ത=tha ഥ=thha ദ=da ധ=dha ന=na പ=pa ഫ=pha ബ=ba ഭ=bha മ=ma യ=ya ര=ra ല=la വ=va ശ=sha ഷ=sha,_tongue_curled സ=sa ഹ=ha ള=la,_tongue_curled ഴ=zha റ=rra`,
  thai: `ก=k=ko_kai ข=kh=kho_khai ค=kh=kho_khwai ฆ=kh=kho_rakhang ง=ng=ngo_ngu จ=j=cho_chan ฉ=ch=cho_ching ช=ch=cho_chang ซ=s=so_so ญ=y=yo_ying ด=d=do_dek ต=t,_hard=to_tao ถ=th=tho_thung ท=th=tho_thahan ธ=th=tho_thong น=n=no_nu บ=b=bo_baimai ป=p,_hard=po_pla ผ=ph=pho_phueng ฝ=f=fo_fa พ=ph=pho_phan ฟ=f=fo_fan ภ=ph=pho_samphao ม=m=mo_ma ย=y=yo_yak ร=r=ro_ruea ล=l=lo_ling ว=w=wo_waen ศ=s=so_sala ษ=s=so_ruesi ส=s=so_suea ห=h=ho_hip อ=silent,_or_o=o_ang ฮ=h=ho_nokhuk ะ=a,_short า=aa เ=e,_before_the_letter แ=ae,_before_the_letter โ=o,_before_the_letter ใ=ai,_before_the_letter ไ=ai,_before_the_letter`,
  lao: `ກ=k ຂ=kh ຄ=kh ງ=ng ຈ=j ສ=s ຊ=s ຍ=ny ດ=d ຕ=t,_hard ຖ=th ທ=th ນ=n ບ=b ປ=p,_hard ຜ=ph ຝ=f ພ=ph ຟ=f ມ=m ຢ=y ລ=l ວ=w ຫ=h ອ=silent,_or_o ຮ=h ະ=a,_short າ=aa ເ=e,_before_the_letter ແ=ae,_before_the_letter ໂ=o,_before_the_letter ໃ=ai,_before_the_letter ໄ=ai,_before_the_letter`,
  khmer: `ក=ka ខ=kha គ=ko ឃ=kho ង=ngo ច=cha ឆ=chha ជ=cho ឈ=chho ញ=nyo ដ=da ឋ=tha ឌ=do ឍ=tho ណ=na ត=ta ថ=tha,_light ទ=to ធ=tho,_light ន=no ប=ba ផ=pha ព=po ភ=pho ម=mo យ=yo រ=ro ល=lo វ=vo ស=sa ហ=ha ឡ=la អ=a`,
  burmese: `က=ka ခ=hka ဂ=ga ဃ=ga,_rare င=nga စ=sa ဆ=hsa ဇ=za ည=nya တ=ta ထ=hta ဒ=da ဓ=da,_rare န=na ပ=pa ဖ=hpa ဗ=ba ဘ=ba,_soft မ=ma ယ=ya ရ=ya,_once_ra လ=la ဝ=wa သ=tha ဟ=ha ဠ=la,_rare အ=a`,
  georgian: `ა=a=an ბ=b=ban გ=g=gan დ=d=don ე=e=en ვ=v=vin ზ=z=zen თ=t,_soft=tan ი=i=in კ=k,_sharp=kan ლ=l=las მ=m=man ნ=n=nar ო=o=on პ=p,_sharp=par ჟ=zh=zhar რ=r=rae ს=s=san ტ=t,_sharp=tar უ=u=un ფ=p,_soft=par ქ=k,_soft=kan ღ=gh=ghan ყ=q,_deep_and_sharp=qar შ=sh=shin ჩ=ch,_soft=chin ც=ts,_soft=tsan ძ=dz=dzil წ=ts,_sharp=tsil ჭ=ch,_sharp=char ხ=kh=khan ჯ=j=jan ჰ=h=hae`,
  armenian: `ա=a=ayb բ=b=ben գ=g=gim դ=d=da ե=ye_or_e=yech զ=z=za է=e=e ը=short_u=et թ=t,_soft=to ժ=zh=zhe ի=i=ini լ=l=lyun խ=kh=khe ծ=ts,_sharp=tsa կ=k,_sharp=ken հ=h=ho ձ=dz=dza ղ=gh=ghat ճ=ch,_sharp=che մ=m=men յ=y=yi ն=n=nu շ=sh=sha ո=vo_or_o=vo չ=ch,_soft=cha պ=p,_sharp=pe ջ=j=je ռ=r,_rolled=ra ս=s=se վ=v=vev տ=t,_sharp=tyun ր=r=re ց=ts,_soft=tso փ=p,_soft=pyur ք=k,_soft=ke օ=o=o ֆ=f=fe`,
};
// What a language writes besides, or says another way.
const extra = {
  fa: `پ=p=pe چ=ch=che ژ=zh=zhe گ=g=gaf`,
  ur: `پ=p=pe ٹ=t,_tongue_curled=te چ=ch=che ڈ=d,_tongue_curled=dal ڑ=r,_tongue_curled=re ژ=zh=zhe گ=g=gaf ں=n,_through_the_nose=nun_ghunna ھ=h,_after_a_letter=do_chashmi_he ے=e=bari_ye`,
  ps: `پ=p=pe ټ=t,_tongue_curled=te چ=ch=che ځ=dz=dze څ=ts=tse ډ=d,_tongue_curled=dal ړ=r,_tongue_curled=re ژ=zh=zhe ږ=g_or_zh=ge ښ=kh_or_sh=khin ګ=g=gaf ڼ=n,_tongue_curled=nun ې=e=ye`,
  ug: `پ=p چ=ch ژ=zh گ=g ڭ=ng ې=e ۆ=ö ۇ=u ۈ=ü ۋ=w ھ=h ە=e,_open`,
};
// Latin letters that are new to somebody who reads English, and pairs that
// sound unlike what they expect.
const latin = {
  es: `ñ=ny,_as_in_“canyon” ll=y j=h,_strong rr=r,_rolled_long h=silent v=b z=th_in_Spain,_s_elsewhere qu=k á=a,_stressed é=e,_stressed`,
  fr: `é=ay è=e,_open ê=e,_long ç=s ou=oo u=ee_with_round_lips eu=u,_as_in_“fur” oi=wa on=o,_through_the_nose an=a,_through_the_nose in=e,_through_the_nose gn=ny ch=sh j=zh r=in_the_throat œ=u,_as_in_“fur”`,
  de: `ä=e,_open ö=e_with_round_lips ü=ee_with_round_lips ß=ss ch=kh,_soft_after_i_and_e sch=sh ei=eye ie=ee eu=oy w=v v=f z=ts j=y sp=shp st=sht`,
  it: `gli=ly gn=ny ch=k gh=g ci=chee ce=che gi=jee ge=je sc=sk,_sh_before_e_and_i zz=ts`,
  pt: `ã=a,_through_the_nose õ=o,_through_the_nose ç=s lh=ly nh=ny ão=ow,_through_the_nose x=sh,_often é=e,_open ê=e,_closed j=zh`,
  nl: `ij=ay ui=ow_with_round_lips eu=u,_as_in_“fur” oe=oo g=kh,_in_the_throat sch=skh uu=ee_with_round_lips aa=ah,_long w=v,_soft`,
  id: `c=ch ng=ng,_as_in_“sing” ngg=ng-g,_as_in_“finger” ny=ny,_as_in_“canyon” sy=sh kh=kh r=r,_rolled e=often_a_short_u`,
  ms: `c=ch ng=ng,_as_in_“sing” ngg=ng-g,_as_in_“finger” ny=ny,_as_in_“canyon” sy=sh e=often_a_short_u`,
  tl: `ng=ng,_as_in_“sing” ñ=ny ts=ch dy=j`,
  vi: `ă=a,_short â=u,_short ê=ay ô=oh ơ=u,_as_in_“fur” ư=oo_with_flat_lips đ=d d=z_in_the_north,_y_in_the_south ph=f th=t,_soft kh=kh nh=ny ng=ng,_as_in_“sing” tr=ch á=rising_tone à=falling_tone ả=dipping_tone ã=broken_rising_tone ạ=low_short_tone`,
  pl: `ą=o,_through_the_nose ę=e,_through_the_nose ł=w ó=oo ń=ny ś=sh,_soft ć=ch,_soft ź=zh,_soft ż=zh,_hard sz=sh,_hard cz=ch,_hard rz=zh w=v c=ts j=y`,
  cs: `á=a,_long č=ch ď=dy é=e,_long ě=ye í=ee ň=ny ř=r_and_zh_at_once š=sh ť=ty ů=oo ž=zh ch=kh c=ts j=y`,
  sk: `á=a,_long ä=e č=ch ď=dy ľ=ly ň=ny ô=uo š=sh ť=ty ž=zh ch=kh c=ts`,
  sl: `č=ch š=sh ž=zh c=ts j=y`,
  sh: `č=ch,_hard ć=ch,_soft đ=j,_soft š=sh ž=zh dž=j,_hard lj=ly nj=ny c=ts j=y`,
  hu: `á=ah,_long é=ay ö=e_with_round_lips ő=the_same,_long ü=ee_with_round_lips ű=the_same,_long ó=oh,_long s=sh sz=s zs=zh cs=ch gy=dy ny=ny ty=ty ly=y c=ts`,
  ro: `ă=u,_as_in_“about” â=far_back_between_i_and_u î=the_same_as_â ș=sh ț=ts ce=che ci=chee che=ke chi=kee`,
  sq: `ë=short_u ç=ch dh=th,_as_in_“this” th=th,_as_in_“think” gj=dy nj=ny q=ty x=dz xh=j y=ee_with_round_lips zh=zh ll=l,_dark rr=r,_rolled`,
  la: `v=w c=always_k ae=eye ā=a,_long ē=e,_long ō=o,_long j=y`,
  ca: `ç=s l·l=l,_long ny=ny ll=ly ix=sh à=a,_open è=e,_open é=e,_closed ò=o,_open`,
  gl: `ñ=ny x=sh ll=y nh=ng,_as_in_“sing” ch=ch`,
  eu: `tx=ch ts=ts,_soft tz=ts x=sh s=between_s_and_sh z=s ñ=ny`,
  sv: `å=oh ä=e,_open ö=u,_as_in_“fur” sj=a_breathy_sh tj=sh,_soft k=sh_before_soft_vowels g=y_before_soft_vowels y=ee_with_round_lips`,
  nb: `æ=a,_as_in_“bad” ø=u,_as_in_“fur” å=oh kj=sh,_soft skj=sh gj=y hv=v y=ee_with_round_lips`,
  nn: `æ=a,_as_in_“bad” ø=u,_as_in_“fur” å=oh kj=sh,_soft skj=sh gj=y kv=kv`,
  da: `æ=e,_open ø=u,_as_in_“fur” å=oh,_open d=soft_th_after_a_vowel g=almost_silent_after_a_vowel`,
  is: `þ=th,_as_in_“think” ð=th,_as_in_“this” æ=eye ö=u,_as_in_“fur” á=ow é=ye í=ee ó=oh ú=oo ý=ee ll=tl au=oy`,
  fo: `ð=mostly_silent æ=a,_long ø=u,_as_in_“fur” á=oa í=ui ó=ou ú=uw ý=ui`,
  fi: `ä=a,_as_in_“bad” ö=u,_as_in_“fur” y=ee_with_round_lips j=y aa=ah,_twice_as_long kk=k,_held`,
  et: `õ=o_with_flat_lips ä=a,_as_in_“bad” ö=u,_as_in_“fur” ü=ee_with_round_lips š=sh ž=zh`,
  lv: `ā=a,_long č=ch ē=e,_long ģ=dy ī=ee ķ=ty ļ=ly ņ=ny š=sh ū=oo ž=zh`,
  lt: `ą=a,_long č=ch ę=e,_long ė=ay į=ee š=sh ų=oo ū=oo ž=zh y=ee`,
  ga: `á=aw é=ay í=ee ó=oh ú=oo bh=v_or_w mh=v_or_w ch=kh dh=y_or_a_soft_gh fh=silent th=h sh=h s=sh_beside_e_and_i`,
  gd: `à=ah è=e,_open ì=ee ò=aw ù=oo bh=v mh=v ch=kh dh=soft_gh fh=silent th=h sh=h`,
  cy: `dd=th,_as_in_“this” ll=an_l_without_voice ff=f f=v ch=kh rh=a_breathy_r w=oo u=ee y=ee_or_u ŵ=oo,_long`,
  af: `ê=e,_open ë=a_new_syllable g=kh,_in_the_throat oe=oo ui=ay_with_round_lips y=ay w=v v=f`,
  lb: `ë=short_u é=ay ä=e,_open éi=ay-ee ou=oh-oo`,
  tr: `ç=ch ğ=silent,_makes_the_vowel_long ı=u_with_flat_lips i=ee ö=u,_as_in_“fur” ş=sh ü=ee_with_round_lips c=j j=zh`,
  az: `ə=a,_as_in_“bad” ç=ch ğ=gh ı=u_with_flat_lips ö=u,_as_in_“fur” ş=sh ü=ee_with_round_lips x=kh q=g,_far_back c=j`,
  uz: `oʻ=o,_closed gʻ=gh sh=sh ch=ch x=kh q=k,_far_back o=aw`,
  tk: `ä=a,_as_in_“bad” ç=ch ž=zh ň=ng ö=u,_as_in_“fur” ş=sh ü=ee_with_round_lips ý=y w=v y=u_with_flat_lips`,
  sw: `ng'=ng,_as_in_“sing” ny=ny dh=th,_as_in_“this” th=th,_as_in_“think” gh=gh ch=ch`,
  mi: `ā=a,_long ē=e,_long ī=ee ō=o,_long ū=oo wh=f ng=ng,_as_in_“sing”`,
  mt: `ċ=ch ġ=j ħ=h,_strong għ=mostly_silent ż=z x=sh q=a_small_break j=y z=ts`,
  kmr: `ç=ch ê=ay î=ee ş=sh û=oo x=kh c=j q=k,_far_back`,
  eo: `ĉ=ch ĝ=j ĥ=kh ĵ=zh ŝ=sh ŭ=w c=ts j=y`,
};
// [sign, sound, name] in the order to learn them.
function letters({ code, script }) {
  if (script === "kana") return [...hiragana, ...katakana];
  if (script === "hangul") return hangul;
  if (script === "cyrillic") return pairs(cyrillic[code] || cyrillic.ru);
  if (script === "latin") return latin[code] ? pairs(latin[code]) : [];
  if (!alphabets[script]) return [];
  return [...pairs(alphabets[script]), ...(extra[code] ? pairs(extra[code]) : [])];
}
// Written from right to left.
const leftward = new Set(["arabic", "hebrew"]);
const toHiragana = (text) => text.replace(/[ァ-ヶ]/g, (c) => String.fromCodePoint(c.codePointAt(0) - 96));
// Kana in Latin letters, for somebody who can't read them yet.
const back = new Map([...sounds].reverse().map(([text, one]) => [one, text]));
for (const [one, text] of Object.entries({ し: "shi", ち: "chi", つ: "tsu", ふ: "fu", じ: "ji", ぢ: "ji", づ: "zu", ん: "n", しゃ: "sha", しゅ: "shu", しょ: "sho", ちゃ: "cha", ちゅ: "chu", ちょ: "cho", じゃ: "ja", じゅ: "ju", じょ: "jo", を: "o", し: "shi" })) back.set(one, text);
function romaji(text) {
  const all = toHiragana(text);
  let out = "";
  for (let i = 0; i < all.length; ) {
    if (all[i] === "っ") {
      const next = back.get(all.slice(i + 1, i + 3)) || back.get(all[i + 1]) || "";
      out += next.startsWith("ch") ? "t" : next[0] || "";
      i++;
    } else if (all[i] === "ー") (out += out.at(-1) || ""), i++;
    else {
      const two = back.get(all.slice(i, i + 2));
      out += two || back.get(all[i]) || all[i];
      i += two ? 2 : 1;
    }
  }
  return out;
}
// What beginners take for each other.
const alike = "シツソン ノメ ぬめあお はほけ るろ われね きさち うつら こい たな にこ もし すむ まほよ へく いり てそ アマ ウワフヲ クケタ コユヨロ チテ ナメ ラフヲ ルレ セサ ホオ ヌスマ ニミ ハヘ エユ ばぱ びぴ ぶぷ べぺ ぼぽ バパ ビピ ブプ ベペ ボポ".split(" ");
const confused = (sign) => [...new Set(alike.filter((group) => group.includes(sign)).flatMap((group) => [...group]))].filter((one) => one !== sign);
module.exports = { letters, hiragana, katakana, leftward, kana, romaji, toHiragana, confused };
