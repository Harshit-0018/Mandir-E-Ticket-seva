import type { FacilityType, TempleContentDocument } from "@mds/contracts";
export interface VisitorReference {
  rail: string;
  airport: string;
  transportUrl: string;
  festival?: { name: string; url: string };
  hours?: { windows: string; url: string };
  aarti?: { times: string[]; url: string };
  policy?: {
    advice?: NonNullable<NonNullable<TempleContentDocument["visitorGuide"]>["advice"]>["code"];
    facilities?: FacilityType[];
    url: string;
  };
}
// Transport hubs are options for onward travel, not a promise of nearest distance or service.
export const visitorData: Record<string, VisitorReference> = {
  "airavatesvara-temple-darasuram": {
    rail: "Thanjavur",
    airport: "Tiruchirappalli",
    transportUrl: "https://www.incredibleindia.gov.in/en/tamil-nadu/thanjavur/airavatesvara-temple",
    hours: {
      windows: "0630-2030",
      url: "https://asi.nic.in/pages/WorldHeritageCholaTemples",
    },
  },
  "ambaji-mata-temple": {
    rail: "Abu Road",
    airport: "Ahmedabad",
    transportUrl: "https://banaskantha.nic.in/tourist-place/ambaji-temple/",
    festival: {
      name: "Diwali",
      url: "https://banaskantha.nic.in/tourist-place/ambaji-temple/",
    },
  },
  "ananthapura-lake-temple-ananthapura": {
    rail: "Kasaragod",
    airport: "Mangaluru",
    transportUrl: "https://www.incredibleindia.gov.in/en/kerala/kasargod/ananthapura-lake-temple",
    hours: {
      windows: "0530-1230 1730-1930",
      url: "https://www.keralatourism.org/malabar/ananthapura-lake-temple/157",
    },
  },
  "arunachaleswarar-temple-tiruvannamalai": {
    rail: "Tiruvannamalai",
    airport: "Chennai",
    transportUrl: "https://tiruvannamalai.nic.in/how-to-reach/",
    hours: {
      windows: "0530-2000",
      url: "https://annamalaiyar.hrce.tn.gov.in/hrcehome/index_temple.php?tid=20343",
    },
  },
  "attukal-bhagavathy-temple-attukal": {
    rail: "Thiruvananthapuram",
    airport: "Thiruvananthapuram",
    transportUrl: "https://www.keralatourism.org/temples/thiruvananthapuram/attukal-bhagavathy",
    festival: {
      name: "Pongala",
      url: "https://www.keralatourism.org/event/attukal-pongala-festival/30//",
    },
  },
  "baba-baidyanath-dham-deoghar": {
    rail: "Deoghar",
    airport: "Deoghar",
    transportUrl: "https://deoghar.nic.in/tourist-place/baidyanath-temple/",
    festival: {
      name: "Shravani Mela",
      url: "https://www.incredibleindia.gov.in/en/festivals-and-events/jharkhand/shravani-mela-deogarh",
    },
  },
  "badrinath-temple": {
    rail: "Rishikesh",
    airport: "Dehradun",
    transportUrl: "https://www.incredibleindia.gov.in/en/uttarakhand/badrinath/badrinath-temple",
  },
  "baijnath-shiva-temple-baijnath": {
    rail: "Pathankot",
    airport: "Kangra",
    transportUrl: "https://hpkangra.nic.in/brief-details-baijnath-temple/",
  },
  "banke-bihari-temple-vrindavan": {
    rail: "Mathura",
    airport: "Agra",
    transportUrl: "https://mathura.nic.in/tourist-place/shri-banke-bihari/",
  },
  "bhimashankar-temple-bhimashankar": {
    rail: "Karjat",
    airport: "Pune",
    transportUrl: "https://maharashtratourism.gov.in/temple/bhimashankar/",
    festival: {
      name: "Maha Shivaratri",
      url: "https://maharashtratourism.gov.in/temple/bhimashankar/",
    },
    hours: {
      windows: "0400-2000",
      url: "https://www.incredibleindia.gov.in/en/maharashtra/pune/bhimashankar-temple",
    },
  },
  "birla-mandir-hyderabad": {
    rail: "Lakdi-ka-pul",
    airport: "Hyderabad",
    transportUrl: "https://hyderabad.telangana.gov.in/tourist-place/birla-mandir/",
  },
  "brahma-temple-pushkar": {
    rail: "Ajmer",
    airport: "Kishangarh",
    transportUrl: "https://indiacinehub.gov.in/location/brahma-temple-pushkar",
  },
  "brihadisvara-temple-thanjavur": {
    rail: "Thanjavur",
    airport: "Tiruchirappalli",
    transportUrl: "https://www.incredibleindia.gov.in/en/tamil-nadu/thanjavur/brihadeeswarar-temple",
    hours: {
      windows: "0600-1230 1600-2030",
      url: "https://www.incredibleindia.gov.in/en/tamil-nadu/thanjavur/brihadeeswarar-temple",
    },
  },
  "chamundeshwari-temple-mysuru": {
    rail: "Mysuru",
    airport: "Mysuru",
    transportUrl: "https://old.karnatakatourism.org/tour-item/chamundeshwari-temple-mysuru/",
    hours: {
      windows: "0730-1400 1500-1800 1930-2100",
      url: "https://mysore.nic.in/en/tourist-place/chamunid-hill/",
    },
  },
  "chennakeshava-temple-belur": {
    rail: "Hassan",
    airport: "Mangaluru",
    transportUrl: "https://karnatakatourism.org/en/attractions/chennakeshava-temple/",
    festival: {
      name: "Divyabrahma Rathotsava",
      url: "https://www.utsav.gov.in/public/view-event/channakeshava-rathotsava-beluru-1",
    },
    hours: {
      windows: "0730-1930",
      url: "https://karnatakatourism.org/en/attractions/chennakeshava-temple/",
    },
  },
  "chintpurni-temple-chintpurni": {
    rail: "Una",
    airport: "Kangra",
    transportUrl: "https://hpuna.nic.in/tourist-place/mata-chintpurni/",
    hours: {
      windows: "0600-2200",
      url: "https://www.incredibleindia.gov.in/en/himachal-pradesh/dharamshala/chintpurni",
    },
  },
  "chottanikkara-bhagavathy-temple-chottanikkara": {
    rail: "Thrippunithura",
    airport: "Kochi",
    transportUrl: "https://www.keralatourism.org/1000festivals/assets/uploads/pdf/1507883152-0.pdf#page=1",
    festival: {
      name: "Makam Thozhal",
      url: "https://www.incredibleindia.gov.in/en/kerala/kochi/chottanikkara-bhagavathy-temple",
    },
    hours: {
      windows: "0400-1200 1600-2030",
      url: "https://www.incredibleindia.gov.in/en/kerala/kochi/chottanikkara-bhagavathy-temple",
    },
  },
  "dakshineswar-kali-temple-kolkata": {
    rail: "Howrah",
    airport: "Kolkata",
    transportUrl: "https://www.incredibleindia.gov.in/en/west-bengal/kolkata/dakshineswar-kali-temple",
    festival: {
      name: "Kali Puja",
      url: "https://newsonair.gov.in/shyama-puja-also-known-as-kali-puja-celebrated-across-west-bengal-with-devotion/",
    },
  },
  "dharmasthala-manjunatha-temple-dharmasthala": {
    rail: "Mangaluru",
    airport: "Mangaluru",
    transportUrl: "https://karnatakatourism.org/en/attractions/sri-manjunatha-temple-dharmasthala/",
  },
  "durgiana-temple-amritsar": {
    rail: "Amritsar",
    airport: "Amritsar",
    transportUrl: "https://amritsar.nic.in/tourist-place/durgianatemple/",
    hours: {
      windows: "0600-2200",
      url: "https://www.incredibleindia.gov.in/en/punjab/amritsar/durgiana-temple",
    },
  },
  "dwarkadhish-temple-dwarka": {
    rail: "Dwarka",
    airport: "Porbandar",
    transportUrl: "https://utsav.gov.in/view-darshan/dwarkadhish-temple-live-darshan-1",
    festival: {
      name: "Janmashtami",
      url: "https://www.incredibleindia.gov.in/en/gujarat/dwarka/dwarkadhish-temple",
    },
  },
  "gangotri-temple-gangotri": {
    rail: "Rishikesh",
    airport: "Dehradun",
    transportUrl: "https://uttarkashi.nic.in/tourist-place/gangotri-dham-uttarkashi/",
  },
  "grishneshwar-temple-verul": {
    rail: "Chhatrapati Sambhajinagar",
    airport: "Chhatrapati Sambhajinagar",
    transportUrl:
      "https://aurangabad.gov.in/en/tourist-place/ellora-leni-and-ghrishneshwar-jyotirlinga-temple-verul/",
    festival: {
      name: "Maha Shivaratri",
      url: "https://maharashtratourism.gov.in/temple/ghrishneshwar/",
    },
    hours: {
      windows: "0530-2130",
      url: "https://www.incredibleindia.gov.in/en/maharashtra/chhatrapati-sambhaji-nagar/grishneshwar-temple",
    },
  },
  "guruvayur-sree-krishna-temple": {
    rail: "Thrissur",
    airport: "Kochi",
    transportUrl: "https://www.incredibleindia.gov.in/en/kerala/thrissur/guruvayur-sri-krishna-temple",
    festival: {
      name: "Guruvayur Ekadasi",
      url: "https://www.keralatourism.org/destination/guruvayoor/74/",
    },
  },
  "hidimba-devi-temple-manali": {
    rail: "Joginder Nagar",
    airport: "Kullu",
    transportUrl: "https://www.incredibleindia.gov.in/en/himachal-pradesh/manali/hidimba-temple",
    hours: {
      windows: "0800-1800",
      url: "https://www.incredibleindia.gov.in/en/himachal-pradesh/manali/hidimba-temple",
    },
  },
  "hoysaleswara-temple-halebidu": {
    rail: "Hassan",
    airport: "Bengaluru",
    transportUrl: "https://hassan.nic.in/en/tourist-place/hoysaleshwara-temple-halebeed/",
    hours: {
      windows: "0630-2100",
      url: "https://old.karnatakatourism.org/tour-item/halebeedu/",
    },
  },
  "jagannath-temple-puri": {
    rail: "Puri",
    airport: "Bhubaneswar",
    transportUrl: "https://puri.odisha.gov.in/en/tourism/tourist-places/shree-jagannath-temple",
    festival: {
      name: "Ratha Yatra",
      url: "https://puri.odisha.gov.in/en/tourism/tourist-places/shree-jagannath-temple",
    },
  },
  "jageshwar-dham-jageshwar": {
    rail: "Kathgodam",
    airport: "Pantnagar",
    transportUrl: "https://almora.nic.in/tourist-place/jageshwar-dham-temples-almora/",
    festival: {
      name: "Shivaratri Mela",
      url: "https://www.incredibleindia.gov.in/en/uttarakhand/almora/jageshwar-dham",
    },
  },
  "jejuri-khandoba-temple-jejuri": {
    rail: "Jejuri",
    airport: "Pune",
    transportUrl: "https://www.utsav.gov.in/public/view-darshan/jejuri-temple-1",
    festival: {
      name: "Bhandara Festival",
      url: "https://maharashtratourism.gov.in/temple/jejuri/",
    },
  },
  "jwala-devi-temple-jawalamukhi": {
    rail: "Jwalamukhi Road",
    airport: "Kangra",
    transportUrl: "https://kangratemples.hp.gov.in/shri-jawala-mata-mandir/",
    festival: {
      name: "Navratri",
      url: "https://apnakangra.hp.gov.in/kangra_attractions/jwala-devi-temple/",
    },
  },
  "kailasanathar-temple-kanchipuram": {
    rail: "Kanchipuram",
    airport: "Chennai",
    transportUrl: "https://www.incredibleindia.gov.in/en/tamil-nadu/kanchipuram/kailasanatha-temple",
    festival: {
      name: "Maha Shivaratri",
      url: "https://www.incredibleindia.gov.in/en/tamil-nadu/kanchipuram/kailasanatha-temple",
    },
    hours: {
      windows: "0900-1230 1600-1830",
      url: "https://www.incredibleindia.gov.in/en/tamil-nadu/kanchipuram/kailasanatha-temple",
    },
  },
  "kaleshwara-mukteshwara-temple-kaleshwaram": {
    rail: "Ramagundam",
    airport: "Hyderabad",
    transportUrl: "https://bhoopalapally.telangana.gov.in/tourist-place/kaleshwara-mukteswara-swamy-temple/",
    festival: {
      name: "Maha Shivaratri",
      url: "https://tourism.telangana.gov.in/page/kaleshwaram",
    },
  },
  "kalighat-kali-temple-kolkata": {
    rail: "Howrah",
    airport: "Kolkata",
    transportUrl:
      "https://wbtourism.gov.in/Religious%20Tourism/details?id=63d800a0e4bbd858c20633ab&template_id=1",
    hours: {
      windows: "0500-1400 1700-2230",
      url: "https://www.incredibleindia.gov.in/en/west-bengal/kolkata/kalighat-temple",
    },
  },
  "kamakhya-temple-guwahati": {
    rail: "Kamakhya",
    airport: "Guwahati",
    transportUrl: "https://indiacinehub.gov.in/location/kamakhya-temple",
    festival: {
      name: "Ambubachi Mela",
      url: "https://www.maakamakhya.org/festival",
    },
    aarti: {
      times: ["19:30"],
      url: "https://www.maakamakhya.org/",
    },
  },
  "kamakshi-amman-temple-kanchipuram": {
    rail: "Kanchipuram",
    airport: "Chennai",
    transportUrl: "https://www.incredibleindia.gov.in/en/tamil-nadu/kanchipuram/kamatchi-amman-temple",
    hours: {
      windows: "0530-1215 1600-2015",
      url: "https://www.incredibleindia.gov.in/en/tamil-nadu/kanchipuram/kamatchi-amman-temple",
    },
  },
  "kanaka-durga-temple-vijayawada": {
    rail: "Vijayawada",
    airport: "Gannavaram",
    transportUrl: "https://utsav.gov.in/view-darshan/sri-kanakadurga-temple-1",
    festival: {
      name: "Dussehra",
      url: "https://www.incredibleindia.gov.in/en/festivals-and-events/andhra-pradesh/dussehra-festival",
    },
  },
  "kanipakam-vinayaka-temple-kanipakam": {
    rail: "Chittoor",
    airport: "Tirupati",
    transportUrl: "https://utsav.gov.in/view-darshan/kanipakam-temple",
    festival: {
      name: "Brahmotsavam",
      url: "https://www.incredibleindia.gov.in/en/festivals-and-events/andhra-pradesh/kanipakam-vinayaka-brahmotsavam",
    },
  },
  "karni-mata-temple-deshnok": {
    rail: "Deshnok",
    airport: "Bikaner",
    transportUrl: "https://www.indiacinehub.gov.in/location/deshnoke-karni-mata-temple",
    hours: {
      windows: "0400-2200",
      url: "https://www.incredibleindia.gov.in/en/rajasthan/bikaner/karni-mata-mandir",
    },
  },
  "kashi-vishwanath-temple-varanasi": {
    rail: "Varanasi Cantt",
    airport: "Varanasi",
    transportUrl: "https://utsav.gov.in/view-darshan/kashi-vishwanath-live-darshan-1",
    policy: {
      advice: "gadgets",
      url: "https://www.shrikashivishwanath.org/pdffile/FAQ_SHRI_KASHI_VISHWANTH_TEMPLE_2_0_pdf.pdf#page=7",
    },
  },
  "kedarnath-temple": {
    rail: "Rishikesh",
    airport: "Dehradun",
    transportUrl: "https://badrinath-kedarnath.gov.in/AboutUs/shri-kedarnath.aspx",
  },
  "khatu-shyam-temple-khatu": {
    rail: "Ringas",
    airport: "Jaipur",
    transportUrl: "https://www.tourism.rajasthan.gov.in/khatu-shyam-temple.html",
  },
  "kollur-mookambika-temple-kollur": {
    rail: "Mookambika Road",
    airport: "Mangaluru",
    transportUrl: "https://karnatakatourism.org/en/attractions/sri-mookambika-temple/",
    festival: {
      name: "Navaratri",
      url: "https://karnatakatourism.org/en/attractions/sri-mookambika-temple/",
    },
    hours: {
      windows: "0500-1330 1500-2100",
      url: "https://itms.kar.nic.in/hrcehome/index_temple.php?action=pooja_info&tid=62",
    },
  },
  "konark-sun-temple-konark": {
    rail: "Puri",
    airport: "Bhubaneswar",
    transportUrl: "https://odishatourism.gov.in/en/places/konark-sun-temple",
    festival: {
      name: "Konark Dance Festival",
      url: "https://puri.odisha.gov.in/en/tourism/tourist-places/konark",
    },
    hours: {
      windows: "0600-2000",
      url: "https://odishatourism.gov.in/en/places/konark-sun-temple",
    },
  },
  "koodalmanikyam-temple-irinjalakuda": {
    rail: "Irinjalakuda",
    airport: "Kochi",
    transportUrl: "https://www.keralatourism.org/1000festivals//assets/uploads/pdf/1507755145-0.pdf#page=1",
    hours: {
      windows: "0330-1130 1700-2030",
      url: "https://www.keralatourism.org/destination/irinjalakuda-koodal-manikyam-temple/76/",
    },
  },
  "krishna-janmasthan-temple-complex-mathura": {
    rail: "Mathura",
    airport: "Delhi",
    transportUrl: "https://mathura.nic.in/tourist-place/shri-krishna-janambhumi/",
    policy: {
      advice: "photos",
      url: "https://mathura.nic.in/culture-heritage/",
    },
  },
  "kukke-subramanya-temple-subrahmanya": {
    rail: "Subramanya Road",
    airport: "Mangaluru",
    transportUrl: "https://karnatakatourism.org/en/attractions/kukke-subramanya-temple/?type%5B%5D=temples",
    hours: {
      windows: "0630-1330 1530-2100",
      url: "https://itms.kar.nic.in/hrcehome/index_temple.php?action=pooja_info&tid=21",
    },
    policy: {
      advice: "modest",
      url: "https://karnatakatourism.org/en/attractions/kukke-subramanya-temple/?type%5B%5D=temples",
    },
  },
  "lingaraj-temple-bhubaneswar": {
    rail: "Bhubaneswar",
    airport: "Bhubaneswar",
    transportUrl: "https://www.incredibleindia.gov.in/en/odisha/bhubaneswar/lingaraj-temple",
    festival: {
      name: "Maha Shivaratri",
      url: "https://www.incredibleindia.gov.in/en/odisha/bhubaneswar/lingaraj-temple",
    },
    hours: {
      windows: "0500-1230 1530-2100",
      url: "https://odishatourism.gov.in/en/places/lingaraj-temple",
    },
    policy: {
      advice: "devices",
      url: "https://www.prod.incredibleindia.gov.in/content/incredible-india-v2/en/itineraries/pan-india/eastern-vignettes.html",
    },
  },
  "maa-bamleshwari-temple-dongargarh": {
    rail: "Dongargarh",
    airport: "Raipur",
    transportUrl: "https://www.utsav.gov.in/view-darshan/maa-bamleshwari-mandir-dongargarh-1",
    festival: {
      name: "Navratri",
      url: "https://www.prod.incredibleindia.gov.in/content/incredible-india-v2/en/destinations/raipur/dongargarh.html",
    },
    hours: {
      windows: "0700-1300 1500-1900",
      url: "https://www.incredibleindia.gov.in/en/chhattisgarh/rajnandgaon/maa-bamleshwari-devi-temple",
    },
  },
  "mahabaleshwar-temple-gokarna": {
    rail: "Gokarna Road",
    airport: "Dabolim",
    transportUrl: "https://karnatakatourism.org/en/destinations/gokarna/",
    festival: {
      name: "Maha Shivaratri",
      url: "https://karnatakatourism.org/en/attractions/mahabaleshwar-temple-gokarna/",
    },
    hours: {
      windows: "0600-1230 1700-2000",
      url: "https://karnatakatourism.org/en/attractions/mahabaleshwar-temple-gokarna/",
    },
    aarti: {
      times: ["20:00"],
      url: "https://karnatakatourism.org/en/attractions/mahabaleshwar-temple-gokarna/",
    },
    policy: {
      advice: "gokarna",
      url: "https://karnatakatourism.org/en/attractions/mahabaleshwar-temple-gokarna/",
    },
  },
  "mahakaleshwar-jyotirlinga-ujjain": {
    rail: "Ujjain",
    airport: "Indore",
    transportUrl: "https://ujjain.nic.in/en/tourist-place/shri-mahakaleshwar-temple/",
    festival: {
      name: "Maha Shivaratri",
      url: "https://www.shrimahakaleshwar.mp.gov.in/temple",
    },
  },
  "mahalakshmi-ambabai-temple-kolhapur": {
    rail: "Kolhapur",
    airport: "Kolhapur",
    transportUrl: "https://maharashtratourism.gov.in/temple/mahalaxmi/",
    festival: {
      name: "Kirnotsav",
      url: "https://maharashtratourism.gov.in/temple/mahalaxmi/",
    },
    hours: {
      windows: "0430-1230 1300-2030",
      url: "https://www.incredibleindia.gov.in/en/maharashtra/kolhapur/mahalaxmi-temple",
    },
    aarti: {
      times: ["19:30"],
      url: "https://www.incredibleindia.gov.in/en/maharashtra/kolhapur/mahalaxmi-temple",
    },
  },
  "mahavir-mandir-patna": {
    rail: "Patna",
    airport: "Patna",
    transportUrl: "https://www.incredibleindia.gov.in/en/bihar/patna/mahavir-mandir",
    policy: {
      facilities: ["parking", "drinking_water"],
      url: "https://tourism.bihar.gov.in/content/dam/bihar-tourism/catalogue/Ready-Reckoner-Book.pdf#page=88",
    },
  },
  "mata-mansa-devi-temple-panchkula": {
    rail: "Chandigarh",
    airport: "Chandigarh",
    transportUrl: "https://www.haryana.gov.in/places-centres/mata-mansa-devi-panchkula/",
  },
  "meenakshi-amman-temple-madurai": {
    rail: "Madurai",
    airport: "Madurai",
    transportUrl: "https://madurai.nic.in/tourist-place/sri-meenakshi-sundareswarar-temple/",
    festival: {
      name: "Chithirai Festival",
      url: "https://www.utsav.gov.in/view-event/chithirai-festival",
    },
  },
  "modhera-sun-temple-modhera": {
    rail: "Mehsana",
    airport: "Ahmedabad",
    transportUrl: "https://mahesana.nic.in/tourist-place/sun-temple-modhera/",
  },
  "mukteshwar-temple-bhubaneswar": {
    rail: "Bhubaneswar",
    airport: "Bhubaneswar",
    transportUrl: "https://odishatourism.gov.in/en/places/mukteswara-temple",
    hours: {
      windows: "0600-1900",
      url: "https://odishatourism.gov.in/en/places/mukteswara-temple",
    },
  },
  "mundeshwari-devi-temple-pawara-hill": {
    rail: "Bhabua Road",
    airport: "Varanasi",
    transportUrl: "https://kaimur.nic.in/tourist-place/maa-mundeshwari-temple-bhagwanpur/",
  },
  "murudeshwar-temple-murudeshwar": {
    rail: "Bhatkal",
    airport: "Mangaluru",
    transportUrl: "https://uttarakannada.nic.in/en/tourist-place/murdeshwara/",
    hours: {
      windows: "0600-2030",
      url: "https://karnatakatourism.org/en/destinations/murudeshwara/",
    },
    policy: {
      advice: "murudeshwar",
      url: "https://karnatakatourism.org/en/destinations/murudeshwara/",
    },
  },
  "nageshwar-jyotirlinga-dwarka": {
    rail: "Dwarka",
    airport: "Jamnagar",
    transportUrl: "https://devbhumidwarka.nic.in/tourist-place/nageshwar-temple/",
    festival: {
      name: "Maha Shivaratri",
      url: "https://www.incredibleindia.gov.in/en/gujarat/dwarka/nageshwar-jyotirlinga",
    },
  },
  "naina-devi-temple-naina-devi": {
    rail: "Anandpur Sahib",
    airport: "Chandigarh",
    transportUrl: "https://rupnagar.nic.in/tourist-place/naina-devi-temple/",
    policy: {
      facilities: ["parking"],
      url: "https://www.utsav.gov.in/public/view-darshan/shri-naina-devi-ji-temple-bilaspur-1",
    },
  },
  "neelkanth-mahadev-temple-neelkanth": {
    rail: "Rishikesh",
    airport: "Dehradun",
    transportUrl: "https://www.incredibleindia.gov.in/en/uttarakhand/rishikesh",
  },
  "omkareshwar-jyotirlinga": {
    rail: "Khandwa",
    airport: "Indore",
    transportUrl: "https://utsav.gov.in/public/view-darshan/shri-omkareshwar-live-darshan",
    policy: {
      advice: "linga",
      url: "https://shriomkareshwar.org/Rules.aspx",
    },
  },
  "palani-murugan-temple": {
    rail: "Palani",
    airport: "Madurai",
    transportUrl: "https://dindigul.nic.in/tourist-place/arulmigu-dhandayuthapani-swamy-temple-palani/",
    hours: {
      windows: "0545-2000",
      url: "https://palanimurugan.hrce.tn.gov.in/hrcehome/index_temple.php?action=pooja_info&tid=32203",
    },
  },
  "pavagadh-kalika-mata-temple-pavagadh": {
    rail: "Champaner",
    airport: "Vadodara",
    transportUrl:
      "https://cdnbbsr.s3waas.gov.in/s3kv01beaf162aa111f4d4f4f006d5949f/uploads/2024/02/2024020282.pdf#page=42",
    festival: {
      name: "Navaratri",
      url: "https://utsav.gov.in/public/view-event/shri-mahakalika-mata-navaratri-mahotsav-pavagadh-1",
    },
    hours: {
      windows: "0500-1900",
      url: "https://www.incredibleindia.gov.in/en/gujarat/vadodara/mahakali-temple",
    },
  },
  "prem-mandir-vrindavan": {
    rail: "Mathura",
    airport: "Delhi",
    transportUrl: "https://mathura.nic.in/tourist-place/prem-mandir/",
    hours: {
      windows: "0830-1200 1630-2030",
      url: "https://www.incredibleindia.gov.in/en/uttar-pradesh/mathura/prem-mandir",
    },
  },
  "ramanathaswamy-temple-rameswaram": {
    rail: "Rameswaram",
    airport: "Madurai",
    transportUrl: "https://ramanathapuram.nic.in/tourist-place/ramanathaswamy-temple/",
    festival: {
      name: "Maha Shivaratri",
      url: "https://www.tnurbantree.tn.gov.in/rameswaram/events-and-festivals/",
    },
  },
  "sabarimala-sree-dharma-sastha-temple": {
    rail: "Chengannur",
    airport: "Kochi",
    transportUrl: "https://www.keralatourism.org/sabarimala/how-to-reach/",
    festival: {
      name: "Makaravilakku",
      url: "https://www.keralatourism.org/sabarimala/events-and-festivals",
    },
  },
  "salasar-balaji-temple-salasar": {
    rail: "Sujangarh",
    airport: "Jaipur",
    transportUrl: "https://devasthan.rajasthan.gov.in/Revised_Final_Report_Salasar.pdf#page=26",
  },
  "sankat-mochan-hanuman-temple-varanasi": {
    rail: "Varanasi Cantt",
    airport: "Varanasi",
    transportUrl: "https://www.utsav.gov.in/public/view-event/sankat-mochan-sangeet-samaroh",
    festival: {
      name: "Sankat Mochan Sangeet Samaroh",
      url: "https://www.darshan.kashi.gov.in/listing-details/shri-sankat-mochan-temple",
    },
  },
  "shani-shingnapur-temple-shingnapur": {
    rail: "Rahuri",
    airport: "Aurangabad",
    transportUrl: "https://maharashtratourism.gov.in/temple/shani-shinganapur/",
    festival: {
      name: "Shani Jayanti",
      url: "https://maharashtratourism.gov.in/temple/shani-shinganapur/",
    },
    policy: {
      facilities: ["parking"],
      url: "https://mpcb.gov.in/sites/default/files/focus-area-reports-documents/Shingnapur_PFR.pdf#page=43",
    },
  },
  "sheetla-mata-temple-gurugram": {
    rail: "Gurugram",
    airport: "Delhi",
    transportUrl: "https://gurugram.gov.in/tourist-place/sheetla-mata-mandir/",
    festival: {
      name: "Navaratri",
      url: "https://gurugram.gov.in/tourist-place/sheetla-mata-mandir/",
    },
  },
  "shirdi-sai-baba-samadhi-mandir": {
    rail: "Shirdi",
    airport: "Shirdi",
    transportUrl:
      "https://maharashtratourism.gov.in/wp-content/uploads/2024/07/MH-Leaflet-Shirdi-Sai-Baba-Slides.pdf#page=3",
    festival: {
      name: "Ram Navami",
      url: "https://www.sai.org.in/sites/default/files/00000_%20Sai%20Baba%20English%20Diary-2021%20final%20SAP%2019-03-2021.pdf#page=18",
    },
    policy: {
      facilities: ["locker", "first_aid"],
      url: "https://www.sai.org.in/en/faq",
    },
  },
  "shore-temple-mamallapuram": {
    rail: "Chengalpattu",
    airport: "Chennai",
    transportUrl: "https://www.incredibleindia.gov.in/en/tamil-nadu/mamallapuram/shore-temple",
    hours: {
      windows: "0600-1800",
      url: "https://www.incredibleindia.gov.in/en/tamil-nadu/mamallapuram/shore-temple",
    },
  },
  "shri-manguesh-temple-mangeshi": {
    rail: "Madgaon",
    airport: "Dabolim",
    transportUrl: "https://southgoa.nic.in/how-to-reach/",
  },
  "shri-ram-janmabhoomi-mandir-ayodhya": {
    rail: "Ayodhya Dham",
    airport: "Ayodhya",
    transportUrl: "https://ayodhya.nic.in/how-to-reach/",
    festival: {
      name: "Ram Navami",
      url: "https://www.incredibleindia.gov.in/en/festivals-and-events/uttar-pradesh/ram-navmi-ayodhya",
    },
  },
  "shri-shantadurga-temple-kavlem": {
    rail: "Madgaon",
    airport: "Dabolim",
    transportUrl: "https://southgoa.nic.in/how-to-reach/",
    hours: {
      windows: "0600-2030",
      url: "https://www.incredibleindia.gov.in/en/goa/goa/shri-shanta-durga-temple",
    },
  },
  "shrinathji-temple-nathdwara": {
    rail: "Mavli",
    airport: "Udaipur",
    transportUrl:
      "https://hte.rajasthan.gov.in/NityaLilasthTilkayatShreeGovindLalJiMaharajGovtGirlsCollegeNathdwaraRUSABeneficiaryCollegeandNAACAccreditedBGrade/23033",
  },
  "siddhivinayak-temple-mumbai": {
    rail: "Dadar",
    airport: "Mumbai",
    transportUrl: "https://utsav.gov.in/public/view-darshan/shri-siddhivinayak-ganpati-darshan-mumbai-1",
    festival: {
      name: "Ganesh Chaturthi",
      url: "https://www.incredibleindia.gov.in/en/maharashtra/mumbai/experiencing-the-essence-of-ganesh-chaturthi",
    },
  },
  "simhachalam-temple-simhachalam": {
    rail: "Visakhapatnam",
    airport: "Visakhapatnam",
    transportUrl:
      "https://www.incredibleindia.gov.in/en/andhra-pradesh/visakhapatnam/varaha-lakshmi-narasimha-temple",
  },
  "somnath-temple-prabhas-patan": {
    rail: "Somnath",
    airport: "Keshod",
    transportUrl: "https://www.utsav.gov.in/view-darshan/somnath-live-darshan",
    aarti: {
      times: ["07:00", "12:00", "19:00"],
      url: "https://somnath.org/faq/",
    },
  },
  "sree-padmanabhaswamy-temple-thiruvananthapuram": {
    rail: "Thiruvananthapuram",
    airport: "Thiruvananthapuram",
    transportUrl: "https://www.keralatourism.org/mobile/travel/thiruvananthapuram/get_sreepadmanabha.html",
    policy: {
      advice: "traditional",
      url: "https://spst.in/dresscode",
    },
  },
  "sri-ranganathaswamy-temple-srirangam": {
    rail: "Tiruchirappalli",
    airport: "Tiruchirappalli",
    transportUrl: "https://tiruchirappalli.nic.in/tourist-place/srirangam-temple/",
  },
  "srisailam-mallikarjuna-temple": {
    rail: "Markapur",
    airport: "Kurnool",
    transportUrl: "https://utsav.gov.in/view-darshan/srisailam-temple",
    festival: {
      name: "Shivaratri Brahmotsavams",
      url: "https://newsonair.gov.in/andhra-pradesh-shivaratri-brahmotsavams-being-celebrated-at-sri-bhramaramba-mallikarjuna-swamy-temple/",
    },
  },
  "swaminarayan-akshardham-delhi": {
    rail: "Akshardham Metro",
    airport: "Delhi",
    transportUrl: "https://akshardham.com/visitor-info/",
    policy: {
      advice: "akshardham",
      facilities: ["cloakroom"],
      url: "https://akshardham.com/visitor-info/",
    },
  },
  "swaminarayan-akshardham-gandhinagar": {
    rail: "Gandhinagar Capital",
    airport: "Ahmedabad",
    transportUrl: "https://www.incredibleindia.gov.in/en/gujarat/gandhinagar/swaminarayan-akshardham-temple",
    festival: {
      name: "Deepotsav",
      url: "https://utsav.gov.in/view-event/festival-of-lights-deepotsav-at-akshardham-gandhinagar",
    },
  },
  "thanumalayan-temple-suchindram": {
    rail: "Nagercoil",
    airport: "Thiruvananthapuram",
    transportUrl:
      "https://www.utsav.gov.in/view-event/margazhi-car-festival-thanumalayan-temple-suchindrum-kanyakumari-1",
    hours: {
      windows: "0400-1230 1630-2030",
      url: "https://hrce.tn.gov.in/hrcehome/index_temple.php?action=pooja_info&tid=38367",
    },
  },
  "thillai-nataraja-temple-chidambaram": {
    rail: "Chidambaram",
    airport: "Puducherry",
    transportUrl:
      "https://www.utsav.gov.in/view-event/arudhra-darisanam-arulmigu-thillai-natarajar-temple-chidambaram-2025-1",
    festival: {
      name: "Arudhra Darisanam",
      url: "https://utsav.gov.in/view-event/arudhra-darisanam-arulmigu-thillai-natarajar-temple-chidambaram-2025-1",
    },
  },
  "thousand-pillar-temple-hanamkonda": {
    rail: "Kazipet",
    airport: "Hyderabad",
    transportUrl: "https://hanumakonda.telangana.gov.in/tourist-place/thousand-pillar-temple/",
    festival: {
      name: "Maha Shivaratri",
      url: "https://www.incredibleindia.gov.in/en/telangana/warangal/thousand-pillar-temple",
    },
    hours: {
      windows: "0500-2100",
      url: "https://www.incredibleindia.gov.in/en/telangana/warangal/thousand-pillar-temple",
    },
  },
  "tirumala-venkateswara-temple": {
    rail: "Tirupati",
    airport: "Tirupati",
    transportUrl: "https://utsav.gov.in/view-darshan/tirumala-tirupati-4",
    festival: {
      name: "Brahmotsavam",
      url: "https://www.tirumala.org/Utsavams.aspx",
    },
    policy: {
      advice: "tirumala",
      url: "https://www.tirumala.org/DressCode.aspx",
    },
  },
  "trimbakeshwar-jyotirlinga-nashik": {
    rail: "Nashik Road",
    airport: "Mumbai",
    transportUrl: "https://maharashtratourism.gov.in/temple/trimbakeshwar/",
  },
  "tulja-bhavani-temple-tuljapur": {
    rail: "Osmanabad",
    airport: "Pune",
    transportUrl: "https://utsav.gov.in/view-darshan/shri-tuljapur-mandir",
    festival: {
      name: "Navratri",
      url: "https://zpdharashiv.maharashtra.gov.in/en/places-centres/tuljabhavani-mandir/",
    },
  },
  "tungnath-temple-tungnath": {
    rail: "Rishikesh",
    airport: "Dehradun",
    transportUrl: "https://rudraprayag.gov.in/tourist-place/chopta/",
  },
  "udupi-sri-krishna-matha-udupi": {
    rail: "Udupi",
    airport: "Mangaluru",
    transportUrl: "https://karnatakatourism.org/en/attractions/udupi-sri-krishna-temple/",
    hours: {
      windows: "0430-2130",
      url: "https://karnatakatourism.org/en/attractions/udupi-sri-krishna-temple/",
    },
  },
  "vadakkunnathan-temple-thrissur": {
    rail: "Thrissur",
    airport: "Kochi",
    transportUrl: "https://www.keralatourism.org/mobile/travel/thrissur/get_Vadakkumnathan.htm",
    festival: {
      name: "Thrissur Pooram",
      url: "https://www.keralatourism.org/destination/vadakkumnatha-temple-thrissur/70/",
    },
    hours: {
      windows: "0400-1100 1700-2030",
      url: "https://www.keralatourism.org/destination/vadakkumnatha-temple-thrissur/70/",
    },
  },
  "vaishno-devi-shrine-katra": {
    rail: "Katra",
    airport: "Jammu",
    transportUrl: "https://reasi.nic.in/tourist-place/shri-mata-vaishno-devi-shrine/",
    festival: {
      name: "Navratri",
      url: "https://www.incredibleindia.gov.in/en/festivals-and-events/vaishno-devi-festival",
    },
  },
  "virupaksha-temple-hampi": {
    rail: "Hosapete",
    airport: "Hubballi",
    transportUrl: "https://vijayanagara.nic.in/en/tourist-place/virupaksha-temple/",
    festival: {
      name: "Rathotsava",
      url: "https://www.incredibleindia.gov.in/en/karnataka/hampi/virupaksha-temple",
    },
    hours: {
      windows: "0600-1200 1630-2100",
      url: "https://www.incredibleindia.gov.in/en/karnataka/hampi/virupaksha-temple",
    },
  },
  "vishnupad-temple-gaya": {
    rail: "Gaya",
    airport: "Gaya",
    transportUrl:
      "https://tourism.bihar.gov.in/content/dam/bihar-tourism/catalogue/Ready-Reckoner-Book.pdf#page=35",
  },
  "vitthal-rukmini-mandir-pandharpur": {
    rail: "Pandharpur",
    airport: "Pune",
    transportUrl: "https://www.utsav.gov.in/public/view-darshan/shri-vitthal-rukmini-temple-pandharpur-1",
  },
  "yadadri-lakshmi-narasimha-temple": {
    rail: "Raigir",
    airport: "Hyderabad",
    transportUrl: "https://yadadri.telangana.gov.in/how-to-reach/",
  },
  "yamunotri-temple-yamunotri": {
    rail: "Rishikesh",
    airport: "Dehradun",
    transportUrl: "https://uttarkashi.nic.in/tourist-place/yamunotri-dham/",
  },
};
