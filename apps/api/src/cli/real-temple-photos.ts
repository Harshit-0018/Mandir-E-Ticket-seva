import type { MediaItem } from "@mds/contracts";

/**
 * One freely licensed Wikimedia Commons photo per real temple. Each was chosen on 4 Dec 2026 from the Commons
 * file page (author, licence and size read from the Commons API, and each picture checked by eye: the temple
 * building, no deity close-ups and no identifiable public figures). Large originals use Commons' 1280px
 * thumbnail; small ones the original file. The credit and licence are shown under the photo and link to the
 * file page, as CC BY-SA and the Government Open Data Licence require.
 */
type Photo = Omit<MediaItem, "primary">;

const BY_SA_4 = { licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0" };
const BY_SA_3 = { licence: "CC BY-SA 3.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0" };
const C = "https://upload.wikimedia.org/wikipedia/commons";
const F = "https://commons.wikimedia.org/wiki/File:";

export const REAL_TEMPLE_PHOTOS: Record<string, Photo> = {
  "kashi-vishwanath-temple-varanasi": {
    url: `${C}/f/ff/Kashi_Vishwanath.jpg`,
    alt: "The gilded spires of Shri Kashi Vishwanath Temple, Varanasi",
    credit: "Architkumar1234",
    ...BY_SA_4,
    sourcePageUrl: `${F}Kashi_Vishwanath.jpg`,
    width: 621,
    height: 452,
  },
  "tirumala-venkateswara-temple": {
    url: `${C}/thumb/4/4e/Tirumala_090615.jpg/1280px-Tirumala_090615.jpg`,
    alt: "Entrance tower of the Sri Venkateswara Temple at Tirumala with the hills behind",
    credit: "Nikhilb239",
    ...BY_SA_4,
    sourcePageUrl: `${F}Tirumala_090615.jpg`,
    width: 1280,
    height: 853,
  },
  "vaishno-devi-shrine-katra": {
    url: `${C}/b/b0/Snowfall_in_Vaishno_Devi.jpg`,
    alt: "The Vaishno Devi Bhawan on the Trikuta hills under snow",
    credit: "Yatin. 123",
    ...BY_SA_4,
    sourcePageUrl: `${F}Snowfall_in_Vaishno_Devi.jpg`,
    width: 501,
    height: 377,
  },
  "siddhivinayak-temple-mumbai": {
    url: `${C}/thumb/7/73/Siddhivinayak_Temple_%28Wednesday_10-12-2008%29.jpg/1280px-Siddhivinayak_Temple_%28Wednesday_10-12-2008%29.jpg`,
    alt: "Shree Siddhivinayak Temple seen from the street at Prabhadevi, Mumbai",
    credit: "Rudolph.A.furtado",
    licence: "Public domain",
    sourcePageUrl: `${F}Siddhivinayak_Temple_(Wednesday_10-12-2008).jpg`,
    width: 1280,
    height: 960,
  },
  "shirdi-sai-baba-samadhi-mandir": {
    url: `${C}/b/b2/Sri_Sai_Baba_Temple_%2C_Shirdi.jpg`,
    alt: "The golden dome of the Sai Baba Samadhi Mandir complex, Shirdi",
    credit: "Nitin3009",
    ...BY_SA_4,
    sourcePageUrl: `${F}Sri_Sai_Baba_Temple_,_Shirdi.jpg`,
    width: 1280,
    height: 640,
  },
  "jagannath-temple-puri": {
    url: `${C}/thumb/b/b7/Shri_Jagannath_temple.jpg/1280px-Shri_Jagannath_temple.jpg`,
    alt: "The main tower of Shri Jagannath Temple, Puri, with the Nilachakra on top",
    credit: "Prachites",
    ...BY_SA_3,
    sourcePageUrl: `${F}Shri_Jagannath_temple.jpg`,
    width: 1280,
    height: 808,
  },
  "meenakshi-amman-temple-madurai": {
    url: `${C}/thumb/c/c6/S-TN-34_Meenakshi_Amman_Temple_South_Gopuram_enriched_with_delicate_Stucco_works.jpg/1280px-S-TN-34_Meenakshi_Amman_Temple_South_Gopuram_enriched_with_delicate_Stucco_works.jpg`,
    alt: "The south gopuram of Meenakshi Amman Temple, Madurai, covered in painted stucco figures",
    credit: "MADHURANTHAKAN JAGADEESAN",
    ...BY_SA_4,
    sourcePageUrl: `${F}S-TN-34_Meenakshi_Amman_Temple_South_Gopuram_enriched_with_delicate_Stucco_works.jpg`,
    width: 1280,
    height: 839,
  },
  "somnath-temple-prabhas-patan": {
    url: `${C}/thumb/1/10/Somanath_mandir_%28cropped%29.jpg/1280px-Somanath_mandir_%28cropped%29.jpg`,
    alt: "Somnath Temple at Prabhas Patan in golden evening light",
    credit: "B. SurajPatro1997",
    ...BY_SA_4,
    sourcePageUrl: `${F}Somanath_mandir_(cropped).jpg`,
    width: 1280,
    height: 1008,
  },
  "mahakaleshwar-jyotirlinga-ujjain": {
    url: `${C}/thumb/7/75/Mahakaleshwar_Temple%2C_Ujjain.jpg/1280px-Mahakaleshwar_Temple%2C_Ujjain.jpg`,
    alt: "Mahakaleshwar Temple, Ujjain, lit up at night",
    credit: "Ashverse",
    ...BY_SA_4,
    sourcePageUrl: `${F}Mahakaleshwar_Temple,_Ujjain.jpg`,
    width: 1280,
    height: 720,
  },
  "guruvayur-sree-krishna-temple": {
    url: `${C}/1/17/Guruvayoor_Temple_1.jpg`,
    alt: "The east entrance of Guruvayur Sree Krishna Temple with its tiled roofs",
    credit: "Susmitanair",
    ...BY_SA_4,
    sourcePageUrl: `${F}Guruvayoor_Temple_1.jpg`,
    width: 897,
    height: 604,
  },
  "sabarimala-sree-dharma-sastha-temple": {
    url: `${C}/thumb/e/ef/Sannidhanam%2C_Sabarimala.jpg/1280px-Sannidhanam%2C_Sabarimala.jpg`,
    alt: "The Sannidhanam at Sabarimala among the forested hills",
    credit: "Praveenp",
    ...BY_SA_4,
    sourcePageUrl: `${F}Sannidhanam,_Sabarimala.jpg`,
    width: 1280,
    height: 853,
  },
  "ramanathaswamy-temple-rameswaram": {
    url: `${C}/thumb/8/84/Ramanathaswamy_temple7.JPG/1280px-Ramanathaswamy_temple7.JPG`,
    alt: "The gilded vimana of Ramanathaswamy Temple, Rameswaram",
    credit: "Ssriram mt",
    ...BY_SA_4,
    sourcePageUrl: `${F}Ramanathaswamy_temple7.JPG`,
    width: 1280,
    height: 1707,
  },
  "dwarkadhish-temple-dwarka": {
    url: `${C}/0/0c/Dwarakadheesh_Temple%2C_2014.jpg`,
    alt: "The carved stone spire of Dwarkadhish Temple, Dwarka, with its flag",
    credit: "Vishnupranay.k",
    ...BY_SA_4,
    sourcePageUrl: `${F}Dwarakadheesh_Temple,_2014.jpg`,
    width: 1024,
    height: 768,
  },
  "kamakhya-temple-guwahati": {
    url: `${C}/thumb/4/48/Kamakhya_Temple_-_DEV_8829.jpg/1280px-Kamakhya_Temple_-_DEV_8829.jpg`,
    alt: "Kamakhya Temple on Nilachal Hill, Guwahati, with its beehive-shaped domes",
    credit: "Devkmaravi",
    ...BY_SA_4,
    sourcePageUrl: `${F}Kamakhya_Temple_-_DEV_8829.jpg`,
    width: 1280,
    height: 854,
  },
  "banke-bihari-temple-vrindavan": {
    url: `${C}/thumb/5/50/Shri_Bankey_Bihari_Mandir%2C_Vrindavan.jpg/1280px-Shri_Bankey_Bihari_Mandir%2C_Vrindavan.jpg`,
    alt: "Shri Banke Bihari Mandir, Vrindavan, decorated with flower garlands",
    credit: "Aliva Sahoo",
    ...BY_SA_3,
    sourcePageUrl: `${F}Shri_Bankey_Bihari_Mandir,_Vrindavan.jpg`,
    width: 1280,
    height: 860,
  },
};

export function mediaFor(slug: string): MediaItem[] {
  const photo = REAL_TEMPLE_PHOTOS[slug];
  return photo ? [{ ...photo, primary: true }] : [];
}
