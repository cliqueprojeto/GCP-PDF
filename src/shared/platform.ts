/** The phone and tablet apps run this same code with the adapters of src/mobile. */
export function isMobile(platform:string=process.platform){return platform==='android'||platform==='ios';}
