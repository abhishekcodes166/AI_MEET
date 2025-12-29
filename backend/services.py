import os
import json
import asyncio
from faster_whisper import WhisperModel
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()

print("Loading Whisper Model...")
whisper_model = WhisperModel("base", device="cpu", compute_type="int8") 
print("Whisper Model Loaded.")


api_key = os.getenv("GEMINI_API_KEY")
if not api_key:
    print("CRITICAL WARNING: GEMINI_API_KEY not found in environment variables!")
else:
    print(f"GEMINI_API_KEY loaded: {api_key[:4]}...{api_key[-4:]}")

genai.configure(api_key=api_key)

async def process_audio(file_path: str):
    """
    Orchestrates the audio processing pipeline.
    """
    print(f"Processing audio: {file_path}")
    
  
    transcript_text, segments_data = transcribe_audio(file_path)
    
   
    summary_data = generate_summary(transcript_text)
    
    return {
        "transcript": transcript_text[:500] + "...",
        "summary": summary_data
    }

def transcribe_audio(file_path: str):
    segments, info = whisper_model.transcribe(file_path, beam_size=5)
    
    full_text = ""
    segments_list = []
    
    for segment in segments:
        full_text += f"{segment.text} "
        segments_list.append({
            "start": segment.start,
            "end": segment.end,
            "text": segment.text
        })
        
    return full_text.strip(), segments_list

def generate_summary(transcript: str):
    
    if not transcript:
        return {"overall": "No audio detected.", "speakers": [], "actions": []}

    prompt = f"""
    You are an expert meeting secretary. Analyze the following meeting transcript.
    
    TRANSCRIPT:
    {transcript}
    
    Output a valid JSON object with the following keys:
    - "overall_summary": A concise paragraph summarizing the meeting.
    - "key_points": A list of bullet points of main topics.
    - "action_items": A list of specific tasks mentioned, with assignees if possible.
    - "speakers": A list of objects {{ "name": "Speaker X", "summary": "What they discussed" }} (Infer speaker names if possible, otherwise use Speaker 1, 2)
    
    IMPORTANT: Return ONLY the raw JSON string. Do not include markdown formatting like ```json ... ```.
    """
    
    models_to_try = [
        "gemini-3-pro-preview",
        "gemini-3-flash-preview", 
        "gemini-2.5-flash",
        "gemini-2.5-pro",
        "gemini-2.0-flash-exp",
    ]

    for model_name in models_to_try:
        try:
            print(f"Trying LLM model: {model_name}...")
            model = genai.GenerativeModel(model_name)
            response = model.generate_content(prompt)
            
            # If successful, process and return
            content = response.text
            if content.startswith("```json"):
                content = content[7:]
            if content.startswith("```"):
                content = content[3:]
            if content.endswith("```"):
                content = content[:-3]
                
            return json.loads(content.strip())
            
        except Exception as e:
            print(f"Model {model_name} failed: {e}")
            error_msg = str(e)
            
            continue

   
    print("All attempted models failed. Listing available models for this API key:")
    try:
        for m in genai.list_models():
            if 'generateContent' in m.supported_generation_methods:
                print(f"- {m.name}")
    except Exception as e:
        print(f"Could not list models: {e}")

    return {
        "overall_summary": f"Error generating summary. All models failed. Check backend terminal for available model list.",
        "key_points": [],
        "action_items": [],
        "speakers": []
    }
