export interface VehicleDetails {
    Make: string;
    Model: string;
    ModelYear: string;
    BodyClass: string;
    Trim?: string;
}

export async function fetchVehicleDetails(vin: string): Promise<VehicleDetails | null> {
    try {
        const response = await fetch(
            `https://vpic.nhtsa.dot.gov/api/vehicles/decodevin/${vin}?format=json`
        );
        const data = await response.json();

        if (!data.Results) return null;

        const getVal = (id: string) => {
            return data.Results.find((item: any) => item.Variable === id)?.Value || "";
        };

        const details: VehicleDetails = {
            Make: getVal("Make"),
            Model: getVal("Model"),
            ModelYear: getVal("Model Year"),
            BodyClass: getVal("Body Class"),
            Trim: getVal("Trim"),
        };

        // Basic validation: if no make, it's likely invalid
        if (!details.Make) return null;

        return details;
    } catch (error) {
        console.error("Failed to fetch VIN details", error);
        return null;
    }
}
