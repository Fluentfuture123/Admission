document.addEventListener("DOMContentLoaded", () => {
  // Get admission ID from URL if it exists
  const urlParams = new URLSearchParams(window.location.search);
  const admissionId = urlParams.get('id');
  
  const admissionMessage = document.getElementById('admissionMessage');
  
  if (admissionId) {
    admissionMessage.innerHTML = `<strong>Your Admission ID:</strong><br><span id="admissionNumber"></span><br><br>Please save this ID for your records. You will need it for any future correspondence.`;
    document.getElementById("admissionNumber").textContent = admissionId;
  }
  

});
