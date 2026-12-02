// Game prices are fictional amounts per inventory unit. Strengths refer to the labelled dosage form.
export const CATALOG_DATE = '2026-12-02';
export const CATALOG_REVIEW = '식약처 품목 허가정보 대조 완료 · 약사 감수 전';

const detail = (code) => `https://nedrug.mfds.go.kr/pbp/CCBBB01/getItemDetail?itemSeq=${code}`;

export const DRUGS = {
  tylenol: {
    name: '타이레놀정500밀리그람', group: '해열·진통', code: '202106092',
    ingredient: '아세트아미노펜', strength: '1정당 500mg', form: '필름코팅정', type: '일반의약품',
    use: '열을 내리거나 두통 등 통증을 완화하는 데 사용한다.',
    caution: '다른 약에도 아세트아미노펜이 들었는지 확인한다. 이 성분이 든 다른 제품과 함께 복용하지 않도록 안내된 품목이다.',
    storage: '밀폐용기에 넣어 1~30℃에 보관한다.',
    source: detail('202106092'), cost: 1800, price: 3000, color: '#b75448'
  },
  geborin: {
    name: '게보린정', group: '해열·진통', code: '197900277',
    ingredient: '아세트아미노펜 · 카페인무수물 · 이소프로필안티피린',
    strength: '1정당 아세트아미노펜 300mg, 카페인무수물 50mg, 이소프로필안티피린 150mg',
    form: '정제', type: '일반의약품', use: '두통 등 통증을 완화하고 열을 내리는 데 사용한다.',
    caution: '아세트아미노펜이 들어 있는 복합제다. 다른 아세트아미노펜 함유 제품과 함께 복용하지 않도록 안내되어 있다.',
    storage: '밀폐용기에 넣어 1~30℃에 보관한다.',
    source: detail('197900277'), cost: 2100, price: 3400, color: '#af667d'
  },
  tymol: {
    name: '타이몰8시간이알서방정650밀리그램', group: '해열·진통', code: '202002173',
    ingredient: '아세트아미노펜', strength: '1정당 650mg', form: '서방정', type: '일반의약품',
    use: '해열과 두통·근육통 등의 완화에 사용한다.',
    caution: '이 품목은 씹거나 으깨거나 녹여 먹지 않고 정제를 그대로 삼키도록 안내되어 있다.',
    storage: '밀폐용기에 넣어 1~30℃에 보관한다.',
    source: detail('202002173'), cost: 2000, price: 3300, color: '#bd8354'
  },
  zyrtec: {
    name: '지르텍정', group: '알레르기', code: '200610765',
    ingredient: '세티리진염산염', strength: '1정당 10mg', form: '필름코팅정', type: '일반의약품',
    use: '계절성·다년성 알레르기비염과 만성 특발성 두드러기 등에 사용한다.',
    caution: '졸음이 나타날 수 있다. 운전이나 기계 조작 시 주의사항을 확인한다.',
    storage: '기밀용기에 넣어 1~30℃에 보관한다.',
    source: detail('200610765'), cost: 2700, price: 4400, color: '#4a9481'
  },
  gelphos: {
    name: '겔포스현탁액', group: '제산제', code: '197400207',
    ingredient: '인산알루미늄겔', strength: '국내용 100g당 인산알루미늄겔 61.9g',
    form: '경구용 현탁액', type: '일반의약품', use: '위산과다에 따른 속쓰림 등의 증상을 개선하는 데 사용한다.',
    caution: '변비가 생길 수 있고 다른 약의 흡수에 영향을 줄 수 있다.',
    storage: '빛을 막는 기밀용기에 담아 1~30℃에 보관한다.',
    source: detail('197400207'), cost: 2100, price: 3500, color: '#43839b'
  },
  lamisil: {
    name: '라미실크림1%', group: '외용 항진균제', code: '199304286',
    ingredient: '테르비나핀염산염', strength: '크림 1g당 10mg', form: '피부용 크림', type: '일반의약품',
    use: '무좀 등 허가된 피부 곰팡이 감염에 사용한다.',
    caution: '피부에 쓰는 외용제다. 눈에 들어가지 않도록 주의한다.',
    storage: '기밀용기에 넣어 실온에 보관한다.',
    source: detail('199304286'), cost: 3600, price: 5500, color: '#78935f'
  },
  norvasc: {
    name: '노바스크정5밀리그람', group: '혈압·순환기', code: '200610660',
    ingredient: '암로디핀베실산염', strength: '1정당 암로디핀으로서 5mg', form: '정제', type: '전문의약품',
    use: '고혈압과 허가된 유형의 협심증 등에 사용한다.',
    caution: '처방전에 따라 조제한다. 포장에 적힌 함량은 암로디핀 기준이다.',
    storage: '기밀용기에 넣어 1~30℃에 보관한다.',
    source: detail('200610660'), cost: 2400, price: 4200, color: '#7b72a3'
  }
};

export const CASES = [
  {
    id: 'two-labels', name: '서점 주인 보라', kind: 'consult', drug: 'tylenol',
    question: '집에 이 두 상자가 있어요. 성분이 겹치는지 같이 봐 주실래요?',
    steps: [
      { prompt: '타이레놀정 상자의 유효성분은?', options: ['아세트아미노펜', '세티리진염산염', '암로디핀베실산염'], answer: 0, why: '타이레놀정500밀리그람 한 정에는 아세트아미노펜 500mg이 들어 있다.' },
      { prompt: '게보린정 성분표에서도 같은 성분을 짚어 주세요.', options: ['카페인무수물', '이소프로필안티피린', '아세트아미노펜'], answer: 2, why: '게보린정의 세 성분 중 아세트아미노펜이 겹친다. 두 품목 모두 같은 성분이 든 다른 약과의 동시 복용을 주의하도록 표시한다.' }
    ],
    guide: '약 이름이 달라도 공통 성분이 있을 수 있다. 두 제품의 유효성분을 대조한다.'
  },
  {
    id: 'rx-strength', name: '꽃집 주인 민수', kind: 'rx', drug: 'norvasc',
    question: '의원에서 받은 처방전을 가져왔어요. 여기 노바스크정5밀리그람이라고 적혀 있네요.',
    steps: [
      { prompt: '가상 처방전과 일치하는 약을 고르세요.', options: ['지르텍정', '노바스크정5밀리그람', '라미실크림1%'], answer: 1, why: '제품명, 함량, 제형을 대조하면 노바스크정5밀리그람이 일치한다.' },
      { prompt: '상자에 표시된 5mg은 무엇을 기준으로 한 값인가요?', options: ['정제 전체 무게', '약 상자 무게', '암로디핀의 양'], answer: 2, why: '표시 함량은 한 정에 든 암로디핀베실산염을 암로디핀으로 환산한 양이다.' }
    ],
    guide: '처방전과 약 상자의 제품명·함량·제형을 확인한다.'
  },
  {
    id: 'extended-release', name: '우체국 직원 선우', kind: 'sale', drug: 'tymol',
    question: '이 타이몰 상자 끝에 적힌 ‘서방정’은 무슨 뜻이에요?',
    steps: [
      { prompt: '이 약이 만들어진 방식을 설명해 주세요.', options: ['피부에서 흡수되는 크림', '성분이 서서히 나오도록 만든 정제', '물에 풀어 쓰는 가루'], answer: 1, why: '서방정은 성분이 몸 안에서 서서히 방출되도록 만든 정제다.' },
      { prompt: '이 제품의 허가사항에 맞는 설명은?', options: ['정제를 그대로 삼킨다', '정제를 으깨어 둔다'], answer: 0, why: '타이몰8시간이알서방정은 씹거나 으깨거나 녹이지 않고 그대로 삼키도록 안내한다.' }
    ],
    guide: '포장의 제형과 해당 제품의 안내 문구를 함께 읽는다.'
  },
  {
    id: 'allergy-label', name: '화원 직원 유진', kind: 'consult', drug: 'zyrtec',
    question: '지르텍정 설명서에서 효능이랑 주의할 점을 구분해 보고 싶어요.',
    steps: [
      { prompt: '효능·효과 항목에서 찾을 수 있는 것은?', options: ['알레르기비염', '졸음', '정제의 무게'], answer: 0, why: '지르텍정은 계절성·다년성 알레르기비염 등에 허가되어 있다.' },
      { prompt: '같은 제품에서 이상반응으로 확인할 것은?', options: ['빛 차단', '졸음'], answer: 1, why: '졸음은 지르텍정의 이상반응에 기재되어 있다.' }
    ],
    guide: '효능과 이상반응은 설명서에서 서로 다른 항목으로 확인한다.'
  },
  {
    id: 'suspension-storage', name: '도예가 해진', kind: 'sale', drug: 'gelphos',
    question: '겔포스현탁액을 찾아왔어요. 이 제품은 어떻게 보관한다고 적혀 있나요?',
    steps: [
      { prompt: '겔포스현탁액의 보관 카드를 골라 주세요.', options: ['원래 상자째 냉동 보관', '빛을 막는 기밀용기, 1~30℃', '햇빛이 드는 온실에 보관'], answer: 1, why: '이 품목은 빛을 막는 기밀용기에 실온 1~30℃로 보관한다.' }
    ],
    guide: '성분뿐 아니라 보관 조건도 제품별 허가정보로 확인한다.'
  },
  {
    id: 'skin-route', name: '러닝 모임 다온', kind: 'sale', drug: 'lamisil',
    question: '라미실크림을 찾고 있어요. 상단의 ‘외용’ 표시는 무슨 뜻인가요?',
    steps: [
      { prompt: '이 제품의 사용 경로를 짚어 주세요.', options: ['귀에 넣기', '입으로 복용', '피부에 바르기'], answer: 2, why: '라미실크림1%는 피부에 바르는 외용 항진균제다.' }
    ],
    guide: '상자에서 제형과 사용 경로를 함께 확인한다.'
  },
  {
    id: 'blurred-rx', name: '수선집 주인 연우', kind: 'inquiry', drug: 'norvasc',
    question: '가상 처방전의 함량 자리가 번져 있어요. 의원에서 확인해 주실 수 있나요?',
    steps: [
      { prompt: '함량을 읽을 수 없는 처방전을 받았어요. 다음 업무는?', options: ['이전 방문의 기억으로 준비', '발행 의원에 문의'], answer: 1, why: '함량을 확인한 뒤에 조제를 진행한다.' },
      { prompt: '의원 회신에 ‘노바스크정5밀리그람’으로 확인됐어요. 일치하는 표시는?', options: ['세티리진염산염 10mg', '아세트아미노펜 500mg', '암로디핀으로서 5mg'], answer: 2, why: '노바스크정5밀리그람의 품목 정보는 암로디핀 기준 5mg이다.' }
    ],
    guide: '확인에 필요한 동안 다른 손님을 응대하고, 의원 회신과 약장 라벨을 대조한다.'
  },
  {
    id: 'combination', name: '동네 기자 하늘', kind: 'consult', drug: 'geborin',
    question: '게보린정 성분표에 세 줄이나 있네요. ‘복합제’라는 게 이런 뜻인가요?',
    steps: [
      { prompt: '한 품목에 유효성분이 여럿 들어 있는 약은?', options: ['복합제', '단일제', '빈 포장'], answer: 0, why: '게보린정에는 아세트아미노펜·카페인무수물·이소프로필안티피린이 함께 들어 있다.' }
    ],
    guide: '제품 하나에 유효성분이 몇 가지 들었는지 살펴본다.'
  },
  {
    id: 'amount-per-unit', name: '문구점 주인 지수', kind: 'sale', drug: 'tylenol',
    question: '타이레놀정 상자에 적힌 500mg은 상자 전체의 무게인가요?',
    steps: [
      { prompt: '이 상자에서 500mg이 가리키는 것은?', options: ['상자 속 정제의 개수', '한 정에 든 아세트아미노펜의 양', '포장지의 무게'], answer: 1, why: '함량을 읽을 때는 성분명과 한 정당 기준을 함께 확인한다.' }
    ],
    guide: 'mg은 무게 단위다. 제품 정보에서 어느 성분을 어떤 단위당 표시했는지 찾는다.'
  },
  {
    id: 'cream-percent', name: '자전거 가게 윤슬', kind: 'consult', drug: 'lamisil',
    question: '라미실크림1%의 성분표에서 크림 1g에 해당하는 양을 찾고 싶어요.',
    steps: [
      { prompt: '라벨에서 ‘크림 1g당’에 이어지는 값은?', options: ['세티리진염산염 10mg', '암로디핀 5mg', '테르비나핀염산염 10mg'], answer: 2, why: '크림 1g당 테르비나핀염산염 10mg은 질량 기준 1%에 해당한다.' }
    ],
    guide: '크림의 농도는 성분 함량과 크림의 기준 무게를 짝지어 읽는다.'
  }
];
