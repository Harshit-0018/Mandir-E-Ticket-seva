import { TempleContentDocument, type FacilityType, type TempleContentInput } from "@mds/contracts";
import type { RealTemple } from "./real-temples.js";
import { directoryData } from "./directory-data.js";

const capturedAt = "2026-12-21";
const reference = (sourceKey: string) => ({ sourceKey, verifiedAt: capturedAt });
export const DIRECTORY_TEMPLES: RealTemple[] = directoryData.map(
  ({ name, slug, hi, ta, te, city, district, stateCode, lat, lng, about, deities, gov, geo }) => {
    const place = city === district ? city : city + ", " + district;
    return {
      slug,
      name,
      bookingMode: "INFO_ONLY",
      reviewComment:
        "Directory research using public tourism and map references. Approximate location. Translations await native review.",
      content: {
        texts: {
          en: {
            name,
            shortDescription: name + " · " + place,
            about,
            visitingTips:
              "The map shows the general area. Check access and opening times locally before travelling.",
          },
          hi: {
            name: hi + " मंदिर",
            shortDescription: hi + " मंदिर · " + place,
            about:
              place +
              " में स्थित " +
              hi +
              " मंदिर। नक्शे पर अनुमानित स्थान दिखाया गया है। यात्रा से पहले स्थानीय रूप से प्रवेश और खुलने के समय की पुष्टि करें।",
          },
          ta: {
            name: ta + " கோயில்",
            shortDescription: ta + " கோயில் · " + place,
            about:
              place +
              " பகுதியில் உள்ள " +
              ta +
              " கோயில். வரைபடத்தில் தோராயமான இடம் காட்டப்பட்டுள்ளது. பயணத்திற்கு முன் நுழைவு விவரங்களையும் திறக்கும் நேரத்தையும் உள்ளூரில் உறுதிப்படுத்தவும்.",
          },
          te: {
            name: te + " ఆలయం",
            shortDescription: te + " ఆలయం · " + place,
            about:
              place +
              " ప్రాంతంలోని " +
              te +
              " ఆలయం. పటంలో ఉజ్జాయింపు స్థానం చూపబడింది. ప్రయాణానికి ముందు ప్రవేశ వివరాలు, తెరిచే సమయాలను స్థానికంగా నిర్ధారించుకోండి.",
          },
        },
        translationStatus: { hi: "MACHINE", ta: "MACHINE", te: "MACHINE" },
        location: { city, district, stateCode, lat, lng, addressLine: name },
        deities: [...deities],
        sources: [
          {
            key: "guide",
            type: "PUBLICATION",
            title: name + " · " + new URL(gov).hostname,
            url: gov,
            capturedAt,
          },
          {
            key: "map",
            type: "PUBLICATION",
            title: "Wikipedia · approximate temple area, not a gate",
            url: geo,
            capturedAt,
          },
        ],
        provenance: { about: reference("guide"), location: reference("map") },
      },
    };
  },
);

type Update = {
  gov: string;
  alias: string;
  facilities?: FacilityType[];
  amenityUrl?: string;
  timings?: [string, string][];
  scheduleUrl?: string;
};
const updates: Record<string, Update> = {
  "palani-murugan-temple": {
    gov: "https://palanimurugan.hrce.tn.gov.in/hrcehome/index_temple.php?action=contact_us&tid=32203",
    alias: "dhandayuthapani",
  },
  "meenakshi-amman-temple-madurai": {
    gov: "https://madurai.nic.in/tourist-place/sri-meenakshi-sundareswarar-temple/",
    alias: "sundareswarar",
  },
  "ramanathaswamy-temple-rameswaram": {
    gov: "https://ramanathapuram.nic.in/tourist-place/ramanathaswamy-temple/",
    alias: "rameswaram",
  },
  "baba-baidyanath-dham-deoghar": {
    gov: "https://deoghar.nic.in/tourist-place/baidyanath-temple/",
    alias: "babadham",
    facilities: ["locker"],
    amenityUrl: "https://www.babadham.org/contact/",
  },
  "dakshineswar-kali-temple-kolkata": {
    gov: "https://www.incredibleindia.gov.in/en/west-bengal/kolkata/dakshineswar-kali-temple",
    alias: "dakshineswar",
  },
  "guruvayur-sree-krishna-temple": {
    gov: "https://www.incredibleindia.gov.in/en/kerala/thrissur/guruvayur-sri-krishna-temple",
    alias: "guruvayoor",
  },
  "kamakhya-temple-guwahati": {
    gov: "https://kamrupmetro.assam.gov.in/tourist-place-detail/218",
    alias: "kamrup",
  },
  "sabarimala-sree-dharma-sastha-temple": {
    gov: "https://www.sabarimala.kerala.gov.in/about-sabarimala.php?lang=en",
    alias: "ayyappa",
  },
  "dwarkadhish-temple-dwarka": {
    gov: "https://devbhumidwarka.nic.in/tourist-place/dwarkadhish-temple/",
    alias: "jagat-mandir",
  },
  "jagannath-temple-puri": {
    gov: "https://puri.odisha.gov.in/en/tourism/tourist-places/shree-jagannath-temple",
    alias: "purushottama-khetra",
  },
  "siddhivinayak-temple-mumbai": {
    gov: "https://mumbaicity.gov.in/en/tourist-place/siddhivinayak-temple/",
    alias: "prabhadevi",
  },
  "somnath-temple-prabhas-patan": {
    gov: "https://girsomnath.nic.in/tourist-place/the-somnath-temple/",
    alias: "veraval",
    facilities: ["footwear_stand", "cloakroom", "wheelchair_access"],
    amenityUrl: "https://somnath.org/faq/",
  },
  "ambaji-mata-temple": {
    gov: "https://banaskantha.nic.in/tourist-place/ambaji-temple/",
    alias: "arasuri",
    facilities: ["wheelchair_access"],
    amenityUrl: "https://www.ambajitemple.in/",
  },
  "badrinath-temple": {
    gov: "https://garhwal.uk.gov.in/badrinath/",
    alias: "badrinath-dham",
  },
  "banke-bihari-temple-vrindavan": {
    gov: "https://mathura.nic.in/tourist-place/shri-banke-bihari/",
    alias: "bankey-bihari",
  },
  "kashi-vishwanath-temple-varanasi": {
    gov: "https://varanasi.nic.in/tourist-place/shri-kashi-vishwanath-temple/",
    alias: "vishvanath",
    facilities: ["locker"],
    amenityUrl: "https://shrikashivishwanath.org/notification",
  },
  "kedarnath-temple": {
    gov: "https://badrinath-kedarnath.gov.in/AboutUs/shri-kedarnath.aspx",
    alias: "panch-kedar",
  },
  "mahakaleshwar-jyotirlinga-ujjain": {
    gov: "https://www.shrimahakaleshwar.mp.gov.in/",
    alias: "mahakal",
  },
  "vaishno-devi-shrine-katra": {
    gov: "https://www.incredibleindia.gov.in/en/jammu-and-kashmir/jammu/vaishno-devi-temple",
    alias: "mata-vaishno-devi",
    facilities: ["cloakroom"],
    amenityUrl: "https://www.maavaishnodevi.org/faq",
  },
  "omkareshwar-jyotirlinga": {
    gov: "https://khandwa.nic.in/en/tourist-place/omkareshwar/",
    alias: "mandhata",
    facilities: ["wheelchair_access"],
    amenityUrl: "https://shriomkareshwar.org/WheelChairService.aspx",
    timings: [
      ["05:00", "12:20"],
      ["13:15", "16:00"],
      ["16:15", "21:30"],
      ["22:00", "22:30"],
    ],
    scheduleUrl: "https://shriomkareshwar.org/Schedules.aspx",
  },
  "shri-ram-janmabhoomi-mandir-ayodhya": {
    gov: "https://postagestamps.gov.in/Pdf/2024/Shri%20Ram%20Janmbhoomi%20Temple_Brochure.pdf#page=2",
    alias: "ram-lalla",
  },
  "shirdi-sai-baba-samadhi-mandir": {
    gov: "https://ahilyanagar.maharashtra.gov.in/en/tourist-place/shirdi/",
    alias: "sainath",
  },
  "trimbakeshwar-jyotirlinga-nashik": {
    gov: "https://nashik.gov.in/en/tourist-place/trimbakeshwar-temple/",
    alias: "trimbakeshwar",
  },
  "tulja-bhavani-temple-tuljapur": {
    gov: "https://maharashtratourism.gov.in/temple/tuljapur/",
    alias: "tuljapur",
  },
  "vitthal-rukmini-mandir-pandharpur": {
    gov: "https://lj.maharashtra.gov.in/en/organization/%E0%A4%B6%E0%A5%8D%E0%A4%B0%E0%A5%80-%E0%A4%B5%E0%A4%BF%E0%A4%A0%E0%A5%8D%E0%A4%A0%E0%A4%B2-%E0%A4%B0%E0%A4%96%E0%A5%81%E0%A4%AE%E0%A4%BE%E0%A4%88-%E0%A4%AE%E0%A4%82%E0%A4%A6%E0%A4%BF%E0%A4%B0/",
    alias: "vithoba",
    timings: [
      ["06:00", "10:45"],
      ["11:15", "16:30"],
      ["17:00", "23:15"],
    ],
    scheduleUrl: "https://vitthalrukminimandir.org/daily_schedule.php",
  },
  "shrinathji-temple-nathdwara": {
    gov: "https://devasthan.rajasthan.gov.in/Files/Nathdwara_Temple_Act%201959_Eng.pdf#page=5",
    alias: "nathdwara",
  },
  "sree-padmanabhaswamy-temple-thiruvananthapuram": {
    gov: "https://www.incredibleindia.gov.in/en/kerala/thiruvananthapuram/sree-padmanabhaswamy-temple",
    alias: "anantha-padmanabha",
    facilities: ["locker"],
    amenityUrl: "https://spst.in/dresscode",
  },
  "srisailam-mallikarjuna-temple": {
    gov: "https://nandyal.ap.gov.in/temple-tourism/",
    alias: "mallikarjuna",
  },
  "kanaka-durga-temple-vijayawada": {
    gov: "https://ntr.ap.gov.in/tourist-place/kanaka-durga-temple-vijayawada/",
    alias: "kanaka-durga",
    facilities: ["cloakroom", "food"],
    amenityUrl: "https://www.kanakadurgamma.org/history",
  },
  "yadadri-lakshmi-narasimha-temple": {
    gov: "https://www.incredibleindia.gov.in/en/telangana/bhongir/sri-lakshmi-narasimha-swamy-temple-yadadri-temple-yadagirigutta-temple",
    alias: "yadagirigutta",
  },
  "sri-ranganathaswamy-temple-srirangam": {
    gov: "https://tiruchirappalli.nic.in/tourist-place/srirangam-temple/",
    alias: "ranganatha",
  },
  "tirumala-venkateswara-temple": {
    gov: "https://tirupati.ap.gov.in/tourist-place/sri-vari-temple-tirumala/",
    alias: "balaji",
  },
  "swaminarayan-akshardham-delhi": {
    gov: "https://delhitourism.gov.in/tourist_place/akshardham_temple.html",
    alias: "swaminarayan",
  },
};

// Use one additive revision for the original catalogue. Never overwrite edited hours,
// translate an existing note automatically or treat a tourism page as a booking URL.
export function directoryUpdate(slug: string, original: TempleContentInput) {
  const update = updates[slug];
  if (!update || original.sources.some((s) => s.key === "directory-guide")) return;
  const d = TempleContentDocument.parse(original);
  const { gov, alias, facilities, amenityUrl, timings, scheduleUrl } = update;
  d.sources.push({
    key: "directory-guide",
    type: "PUBLICATION",
    title: "Temple and locality · " + new URL(gov).hostname,
    url: gov,
    capturedAt,
  });
  if (d.tags.length < 12 && !d.tags.includes(alias)) d.tags.push(alias);
  if (facilities && amenityUrl && !d.facilities.length && !d.provenance.facilities) {
    d.facilities = facilities.map((type) => ({ type, available: true }));
    d.sources.push({
      key: "visitor-services",
      type: "OFFICIAL_SITE",
      title: "Visitor services",
      url: amenityUrl,
      capturedAt,
    });
    d.provenance.facilities = reference("visitor-services");
  }
  if (timings && scheduleUrl && !d.timings.length) {
    d.timings = timings.map(([opens, closes]) => ({
      days: [0, 1, 2, 3, 4, 5, 6],
      opens,
      closes,
      label: "Darshan",
    }));
    d.sources.push({
      key: "daily-darshan",
      type: "OFFICIAL_SITE",
      title: "Regular darshan schedule",
      url: scheduleUrl,
      capturedAt,
    });
    d.provenance.timings = reference("daily-darshan");
  }
  return d;
}
