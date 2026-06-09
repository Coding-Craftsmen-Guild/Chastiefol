[ApiController]
[Route("api/orders")]
public class OrdersController : ControllerBase
{
    private readonly IOrderService _service;
    public OrdersController(IOrderService service) { _service = service; }
    [HttpGet("{id}")]
    public IActionResult Get(int id) => Ok(_service.Find(id));
}
