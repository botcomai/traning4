import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

// Define CORS headers so our frontend web app can call this function safely
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight requests (Browser security requirement)
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Parse the JSON body sent from your frontend or database webhook
    const { to, msg, sender_id } = await req.json()

    // Validate inputs
    if (!to || !msg) {
      return new Response(
        JSON.stringify({ error: 'Missing required parameters: "to" and "msg" are required.' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      )
    }

    // Default sender_id if the frontend doesn't provide one
    const sender = sender_id || 'Data4Ghana';

    // The active API key for BulkSMSGh
    const apiKey = '8692ba16-ebb4-4f5a-a96d-e19ca0d94ee4';

    // Construct the unique BulkSMSGh URL with query parameters
    const url = new URL('https://clientlogin.bulksmsgh.com/smsapi');
    url.searchParams.append('key', apiKey);
    url.searchParams.append('to', to);
    url.searchParams.append('msg', msg);
    url.searchParams.append('sender_id', sender);

    console.log(`Sending SMS to ${to} via BulkSMSGh...`);

    // Execute the GET request to BulkSMSGh
    const response = await fetch(url.toString(), {
      method: 'GET',
    });

    // Read the API response (usually a string like "1000|Success")
    const responseText = await response.text();

    if (!response.ok) {
      throw new Error(`BulkSMSGh API failed: ${responseText}`);
    }

    // Return the successful transmission back to whoever called this function
    return new Response(
      JSON.stringify({ success: true, message: 'SMS Successfully Dispatched', details: responseText }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    )

  } catch (error) {
    console.error("SMS Function Error:", error.message);
    
    // Return a clean error if something breaks
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    )
  }
})
